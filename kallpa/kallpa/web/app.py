"""Aplicación web de KALLPA (FastAPI). Roles: alumno, consejero, docente y admin."""
from __future__ import annotations

import logging
import os
import threading
from collections import OrderedDict
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from kallpa import db
from kallpa.chat.service import Assistant, ChatSession
from kallpa.config import REPORTS, get_settings
from kallpa.support.catalog import CATALOG
from kallpa.tutor import guards
from kallpa.web.security import (
    SECURITY_HEADERS,
    RateLimiter,
    dummy_verify,
    new_token,
    token_hash,
    verify_password,
)

log = logging.getLogger("kallpa.web")
STATIC = Path(__file__).parent / "static"
COOKIE = "kallpa_sesion"
SESSION_HOURS = 8
MAX_BODY = 64 * 1024
LOGIN_RATE = int(os.getenv("KALLPA_LOGIN_RATE", "8"))  # intentos de login por minuto por IP
settings = get_settings()

@asynccontextmanager
async def lifespan(_app: FastAPI):
    from kallpa import pipeline
    from kallpa.config import ARTIFACTS
    db.init()
    if not (ARTIFACTS / "registro_modelos.json").is_file():
        log.warning("Modelos no encontrados: entrenando ahora (en producción se entrena al desplegar).")
        pipeline.train()
    log.info("datos: %s", pipeline.seed_database())
    assistant()
    yield


app = FastAPI(
    title="KALLPA", version="1.0.0", lifespan=lifespan,
    docs_url=None if settings.is_prod else "/docs", redoc_url=None,
    openapi_url=None if settings.is_prod else "/openapi.json",
)
limiter = RateLimiter()
_assistant: Assistant | None = None
_chat_sessions: OrderedDict[str, ChatSession] = OrderedDict()
_chat_lock = threading.Lock()


def assistant() -> Assistant:
    global _assistant
    if _assistant is None:
        _assistant = Assistant()
    return _assistant


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "desconocido"


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    # 0) Solo dominios permitidos (evita ataques de cabecera Host). /health queda libre para Render.
    host = request.headers.get("host", "").split(":")[0].lower()
    if request.url.path != "/health" and host not in settings.allowed_hosts:
        return JSONResponse({"detail": "Host no permitido."}, status_code=400)
    # 1) Tamaño máximo del cuerpo
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_BODY:
        return JSONResponse({"detail": "Solicitud demasiado grande."}, status_code=413)
    # 2) Protección CSRF: toda escritura debe venir de nuestra página (cabecera propia + mismo origen)
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        if request.headers.get("x-kallpa") != "1":
            return JSONResponse({"detail": "Solicitud no permitida."}, status_code=403)
        origin = request.headers.get("origin")
        if origin and origin.split("://", 1)[-1].split("/")[0] != request.headers.get("host", ""):
            return JSONResponse({"detail": "Origen no permitido."}, status_code=403)
    # 3) Límite general por IP
    if not limiter.allow(f"global:{_client_ip(request)}", 240, 60):
        return JSONResponse({"detail": "Demasiadas solicitudes. Intenta en un minuto."}, status_code=429)
    response = await call_next(request)
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    if settings.is_prod:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.exception_handler(Exception)
async def generic_error(request: Request, exc: Exception):
    log.exception("error no controlado en %s", request.url.path)
    return JSONResponse({"detail": "Ocurrió un error. Intenta de nuevo."}, status_code=500)


# --- Autenticación ------------------------------------------------------------------------------
class CurrentUser(BaseModel):
    id: int
    username: str
    role: str
    estudiante_id: str | None
    token_hash: str


def current_user(request: Request) -> CurrentUser:
    token = request.cookies.get(COOKIE)
    if not token or len(token) > 100:
        raise HTTPException(401, "Inicia sesión.")
    th = token_hash(token)
    with db.session() as s:
        sess = s.get(db.AuthSession, th)
        if sess is None or sess.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
            raise HTTPException(401, "Tu sesión expiró. Inicia sesión de nuevo.")
        u = s.get(db.User, sess.user_id)
        if u is None:
            raise HTTPException(401, "Inicia sesión.")
        return CurrentUser(id=u.id, username=u.username, role=u.role, estudiante_id=u.estudiante_id, token_hash=th)


def require(*roles: str):
    def dep(user: CurrentUser = Depends(current_user)) -> CurrentUser:
        if user.role not in roles:
            raise HTTPException(403, "No tienes permiso para esto.")
        return user
    return dep


class LoginIn(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=1, max_length=200)


@app.post("/api/login")
def login(data: LoginIn, request: Request, response: Response):
    ip = _client_ip(request)
    if not limiter.allow(f"login:{ip}", LOGIN_RATE, 60):
        raise HTTPException(429, "Demasiados intentos. Espera un minuto.")
    with db.session() as s:
        u = s.scalar(select(db.User).where(db.User.username == data.username))
        now = datetime.now(UTC)
        if u is None:
            dummy_verify(data.password)
            raise HTTPException(401, "Usuario o contraseña incorrectos.")
        if u.locked_until and u.locked_until.replace(tzinfo=UTC) > now:
            raise HTTPException(423, "Cuenta bloqueada temporalmente por intentos fallidos.")
        if not verify_password(data.password, u.password_hash):
            u.failed_logins += 1
            if u.failed_logins >= 5:
                u.locked_until, u.failed_logins = now + timedelta(minutes=15), 0
                db.audit(s, u.username, "cuenta_bloqueada")
            s.commit()
            raise HTTPException(401, "Usuario o contraseña incorrectos.")
        u.failed_logins, u.locked_until = 0, None
        s.query(db.AuthSession).filter(db.AuthSession.expires_at < now).delete()
        token, th = new_token()
        s.add(db.AuthSession(token_hash=th, user_id=u.id, expires_at=now + timedelta(hours=SESSION_HOURS)))
        db.audit(s, u.username, "login")
        s.commit()
        response.set_cookie(COOKIE, token, max_age=SESSION_HOURS * 3600, httponly=True, samesite="strict",
                            secure=settings.is_prod, path="/")
        return {"username": u.username, "role": u.role}


@app.post("/api/logout")
def logout(response: Response, user: CurrentUser = Depends(current_user)):
    with db.session() as s:
        sess = s.get(db.AuthSession, user.token_hash)
        if sess:
            s.delete(sess)
        db.audit(s, user.username, "logout")
        s.commit()
    with _chat_lock:
        _chat_sessions.pop(user.token_hash, None)
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@app.get("/api/me")
def me(user: CurrentUser = Depends(current_user)):
    return {"username": user.username, "role": user.role, "estudiante_id": user.estudiante_id}


# --- Alumno -------------------------------------------------------------------------------------
def _student(estudiante_id: str | None):
    if not estudiante_id:
        return None
    with db.session() as s:
        return s.get(db.Student, estudiante_id)


class ChatIn(BaseModel):
    mensaje: str = Field(min_length=1, max_length=2000)
    codigo: str = Field(default="", max_length=4000)


@app.post("/api/chat")
def chat(data: ChatIn, request: Request, user: CurrentUser = Depends(require("alumno"))):
    if not limiter.allow(f"chat:{user.id}", 20, 60):
        raise HTTPException(429, "Vas muy rápido. Espera un momento antes de enviar otro mensaje.")
    import pandas as pd
    st = _student(user.estudiante_id)
    student_row = pd.Series(st.datos) if st else None
    with _chat_lock:
        sess = _chat_sessions.pop(user.token_hash, None) or ChatSession()
        _chat_sessions[user.token_hash] = sess
        while len(_chat_sessions) > 1000:
            _chat_sessions.popitem(last=False)
    out = assistant().reply(data.mensaje, sess, student_row, code=data.codigo)
    with db.session() as s:
        if out.get("agente") == "bienestar":
            s.add(db.WellbeingReferral(estudiante_id=user.estudiante_id, nivel=out.get("nivel_bienestar", "malestar")))
            db.audit(s, "sistema", "derivacion_bienestar", user.estudiante_id, {"nivel": out.get("nivel_bienestar")})
        if out.get("agente") == "tutor" and out.get("tema") not in {None, "fuera_de_tema", "bienestar"}:
            s.add(db.TutorEvent(tema=str(out["tema"])[:80], nivel=int(out.get("nivel", 1)),
                                proveedor=str(out.get("proveedor", "offline"))[:20],
                                codigo_quitado=int(out.get("filtros", {}).get("codigo_quitado", 0)),
                                pidio_solucion=guards.asks_solution(data.mensaje)))
        s.commit()
    keys = ["respuesta", "agente", "fuentes", "proveedor", "nivel", "nivel_nombre", "tema", "derivacion_humana",
            "filtros", "enrutamiento"]
    return {k: out[k] for k in keys if k in out}


@app.get("/api/alumno/resumen")
def student_summary(user: CurrentUser = Depends(require("alumno"))):
    import pandas as pd
    st = _student(user.estudiante_id)
    if st is None:
        raise HTTPException(404, "No hay datos de alumno vinculados a esta cuenta.")
    avance = Assistant.avance(pd.Series(st.datos))
    with db.session() as s:
        case = s.scalar(select(db.Case).where(db.Case.estudiante_id == st.estudiante_id))
    d = st.datos
    return {
        "estudiante_id": st.estudiante_id, "carrera": d["carrera"], "ciclo": d["ciclo_actual"],
        "creditos": [d["creditos_aprobados"], d["creditos_carrera"]], "pendientes": avance.get("pendientes", []),
        "checkin_pendiente": bool(case and case.checkin == "pendiente"),
        "bienvenida": d["ciclo_actual"] <= 2,
    }


class CheckinIn(BaseModel):
    respuesta: Literal["bien", "ayuda", "hablar"]


@app.post("/api/alumno/checkin")
def student_checkin(data: CheckinIn, user: CurrentUser = Depends(require("alumno"))):
    with db.session() as s:
        case = s.scalar(select(db.Case).where(db.Case.estudiante_id == user.estudiante_id))
        if case is None:
            raise HTTPException(404, "No hay nada pendiente.")
        case.checkin, case.actualizado = data.respuesta, datetime.now(UTC)
        db.audit(s, user.username, "checkin", user.estudiante_id, {"respuesta": data.respuesta})
        s.commit()
    msg = {"bien": "¡Qué bueno! Si algo cambia, aquí estamos.",
           "ayuda": "Gracias por contarnos. Una persona de Bienestar revisará tu caso esta semana.",
           "hablar": "Perfecto. Bienestar te contactará para conversar. También puedes escribir aquí cuando quieras."}
    return {"mensaje": msg[data.respuesta]}


# --- Consejero ----------------------------------------------------------------------------------
@app.get("/api/consejero/casos")
def counselor_cases(estado: Literal["propuesto", "aprobado", "rechazado", "todos"] = "propuesto",
                    limite: int = 50, user: CurrentUser = Depends(require("consejero", "admin"))):
    limite = max(1, min(limite, 200))
    with db.session() as s:
        q = select(db.Case, db.Student).join(db.Student, db.Case.estudiante_id == db.Student.estudiante_id)
        if estado != "todos":
            q = q.where(db.Case.estado == estado)
        rows = s.execute(q.order_by(db.Student.alerta.desc(), db.Case.beneficio_estimado.desc(),
                                    db.Student.riesgo.desc()).limit(limite)).all()
        totals = s.execute(select(db.Case.estado, func.count(), func.sum(db.Case.costo_soles))
                           .group_by(db.Case.estado)).all()
        db.audit(s, user.username, "ver_casos", detalle={"estado": estado})
        s.commit()
    casos = []
    for c, st in rows:
        d = st.datos
        casos.append({
            "id": c.id, "estudiante_id": st.estudiante_id, "carrera": d["carrera"], "ciclo": d["ciclo_actual"],
            "riesgo": round(st.riesgo, 3), "alerta": st.alerta, "motivos": st.motivos, "aclaraciones": st.aclaraciones,
            "apoyo": c.apoyo, "apoyo_nombre": CATALOG[c.apoyo].nombre if c.apoyo in CATALOG else "Solo seguimiento",
            "referencia": CATALOG[c.apoyo].referencia if c.apoyo in CATALOG else "",
            "con_recordatorio": c.con_recordatorio,
            "beneficio_estimado": round(c.beneficio_estimado, 3), "costo_soles": c.costo_soles,
            "estado": c.estado, "checkin": c.checkin, "nota": c.nota,
        })
    resumen = {e: {"casos": n, "soles": round(t or 0, 2)} for e, n, t in totals}
    return {"casos": casos, "resumen": resumen}


class DecisionIn(BaseModel):
    decision: Literal["aprobado", "rechazado"]
    nota: str = Field(default="", max_length=500)


@app.post("/api/consejero/casos/{case_id}/decision")
def counselor_decision(case_id: int, data: DecisionIn, user: CurrentUser = Depends(require("consejero", "admin"))):
    with db.session() as s:
        case = s.get(db.Case, case_id)
        if case is None:
            raise HTTPException(404, "Caso no encontrado.")
        case.estado, case.decidido_por, case.nota = data.decision, user.username, data.nota.strip() or None
        case.actualizado = datetime.now(UTC)
        db.audit(s, user.username, f"caso_{data.decision}", case.estudiante_id, {"caso": case_id, "apoyo": case.apoyo})
        s.commit()
    return {"ok": True}


@app.get("/api/consejero/derivaciones")
def referrals(user: CurrentUser = Depends(require("consejero", "admin"))):
    with db.session() as s:
        rows = s.scalars(select(db.WellbeingReferral).order_by(db.WellbeingReferral.creado.desc()).limit(50)).all()
        return [{"id": r.id, "estudiante_id": r.estudiante_id, "nivel": r.nivel, "estado": r.estado,
                 "creado": r.creado.isoformat()} for r in rows]


# --- Docente -----------------------------------------------------------------------------------
@app.get("/api/docente/tablero")
def teacher_dashboard(user: CurrentUser = Depends(require("docente", "admin"))):
    """Solo datos agregados: el docente nunca ve las conversaciones de los alumnos."""
    with db.session() as s:
        rows = s.execute(select(db.TutorEvent.tema, func.count()).group_by(db.TutorEvent.tema)).all()
        total = sum(n for _, n in rows) or 1
        sol = s.scalar(select(func.count()).where(db.TutorEvent.pidio_solucion.is_(True))) or 0
        quit_ = s.scalar(select(func.sum(db.TutorEvent.codigo_quitado))) or 0
        niveles = dict(s.execute(select(db.TutorEvent.nivel, func.count()).group_by(db.TutorEvent.nivel)).all())
        sim = s.scalar(select(func.count()).where(db.TutorEvent.proveedor == "simulado")) or 0
    temas = sorted(({"tema": t, "consultas": n, "porcentaje": round(100 * n / total, 1)} for t, n in rows),
                   key=lambda x: -x["consultas"])
    return {"total": total, "temas": temas, "pidieron_solucion_pct": round(100 * sol / total, 1),
            "bloques_quitados": int(quit_), "niveles": {str(k): v for k, v in niveles.items()},
            "eventos_simulados": sim}


# --- Admin -------------------------------------------------------------------------------------
@app.get("/api/admin/auditoria")
def audit_log(user: CurrentUser = Depends(require("admin"))):
    with db.session() as s:
        rows = s.scalars(select(db.AuditLog).order_by(db.AuditLog.creado.desc()).limit(100)).all()
        return [{"actor": r.actor, "accion": r.accion, "objetivo": r.objetivo, "creado": r.creado.isoformat()}
                for r in rows]


@app.get("/api/admin/evaluacion")
def evaluation(user: CurrentUser = Depends(require("admin", "consejero", "docente"))):
    path = REPORTS / "evaluacion.json"
    if not path.is_file():
        raise HTTPException(404, "Aún no hay evaluación. Ejecuta: python -m kallpa.cli evaluate")
    import json
    return json.loads(path.read_text("utf-8"))


# --- Páginas -----------------------------------------------------------------------------------
@app.get("/health")
def health():
    return {"ok": True}


app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/")
def index():
    return FileResponse(STATIC / "index.html")
