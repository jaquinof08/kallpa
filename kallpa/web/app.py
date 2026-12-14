"""Aplicación web de KALLPA (FastAPI). Roles: alumno, consejero, docente y admin."""
from __future__ import annotations

import logging
import os
import secrets
import threading
import time
from collections import OrderedDict
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import case, func, select
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException

from kallpa import db, llm
from kallpa.chat import becas
from kallpa.chat.service import Assistant, ChatSession
from kallpa.config import REPORTS, get_settings
from kallpa.support.allocate import Budget
from kallpa.support.catalog import CATALOG
from kallpa.tutor import courses, defense, guards
from kallpa.tutor.tutor import TutorSession
from kallpa.web.security import (
    SECURITY_HEADERS,
    RateLimiter,
    dummy_verify,
    hash_password,
    new_token,
    token_hash,
    verify_password,
)

log = logging.getLogger("kallpa.web")
STATIC = Path(__file__).parent / "static"
COOKIE = "kallpa_sesion"
SESSION_HOURS = 8
MAX_BODY = 64 * 1024
# Solo estas rutas aceptan más, y solo a un docente o administrador con sesión abierta.
MAX_BODY_MATERIAL = {"/api/docente/materiales": 1024 * 1024, "/api/docente/materiales/pdf": 14 * 1024 * 1024 + 64 * 1024}
LOGIN_RATE = int(os.getenv("KALLPA_LOGIN_RATE", "8"))  # intentos de login por minuto por IP
# Peticiones por minuto por IP. Un laboratorio entero puede salir por una sola IP (NAT de la universidad),
# así que el tope es holgado; los límites finos van por usuario (chat, defensa) y por cuenta (bloqueo).
GLOBAL_RATE = int(os.getenv("KALLPA_GLOBAL_RATE", "900"))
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
    pipeline.restore_demo_passwords()
    if pipeline.secure_admin():
        log.warning("admin1 usaba la contraseña demo: deberá crear la suya al entrar.")
    courses.ensure_default_course()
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
_tutor_sessions: OrderedDict[str, TutorSession] = OrderedDict()
_chat_lock = threading.Lock()


def assistant() -> Assistant:
    global _assistant
    if _assistant is None:
        _assistant = Assistant()
    return _assistant


TRUST_CLOUDFLARE = os.getenv("KALLPA_BEHIND_CLOUDFLARE", "") == "1"


def _client_ip(request: Request) -> str:
    # En Render todo el tráfico pasa por Cloudflare, que fija CF-Connecting-IP con la IP real del visitante.
    # X-Forwarded-For NO sirve para esto: Render solo le agrega datos y un atacante podría inventar su IP
    # para saltarse los límites de intentos.
    if TRUST_CLOUDFLARE:
        cf = request.headers.get("cf-connecting-ip", "").strip()
        if cf:
            return cf[:64]
    return request.client.host if request.client else "desconocido"


def _max_body(request: Request) -> int:
    big = MAX_BODY_MATERIAL.get(request.url.path)
    if big is None or request.method != "POST":
        return MAX_BODY
    try:
        user = current_user(request)
    except HTTPException:
        return MAX_BODY
    return big if user.role in {"docente", "admin"} and not user.debe_cambiar else MAX_BODY


class BodyLimit:
    """Corta los envíos demasiado grandes, también los que llegan por partes sin decir cuánto pesan."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] in {"GET", "HEAD", "OPTIONS"}:
            return await self.app(scope, receive, send)
        request = Request(scope)
        too_big = JSONResponse({"detail": "Lo que enviaste es demasiado grande."}, status_code=413,
                               headers=SECURITY_HEADERS)
        length = request.headers.get("content-length", "")
        if length.isdigit() and "transfer-encoding" not in request.headers:
            # El servidor web garantiza que el cuerpo mide lo que dice esta cabecera.
            if int(length) > MAX_BODY and int(length) > await run_in_threadpool(_max_body, request):
                return await too_big(scope, receive, send)
            return await self.app(scope, receive, send)
        limit, chunks, size, more = await run_in_threadpool(_max_body, request), [], 0, True
        while more:
            msg = await receive()
            if msg["type"] != "http.request":  # el navegador cortó la conexión
                return None
            size += len(msg.get("body", b""))
            if size > limit:
                return await too_big(scope, receive, send)
            chunks.append(msg.get("body", b""))
            more = msg.get("more_body", False)
        body, sent = b"".join(chunks), False

        async def replay():
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}

        return await self.app(scope, replay, send)


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    # 0) Solo dominios permitidos (evita ataques de cabecera Host). /health queda libre para Render.
    host = request.headers.get("host", "").split(":")[0].lower()
    if request.url.path != "/health" and host not in settings.allowed_hosts:
        return JSONResponse({"detail": "Host no permitido."}, status_code=400)
    # 1) El tamaño máximo del cuerpo lo revisa BodyLimit, antes de llegar aquí.
    # 2) Protección CSRF: toda escritura debe venir de nuestra página (cabecera propia + mismo origen)
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        if request.headers.get("x-kallpa") != "1":
            return JSONResponse({"detail": "Solicitud no permitida."}, status_code=403)
        origin = request.headers.get("origin")
        if origin and origin.split("://", 1)[-1].split("/")[0] != request.headers.get("host", ""):
            return JSONResponse({"detail": "Origen no permitido."}, status_code=403)
    # 3) Límite general por IP
    if not limiter.allow(f"global:{_client_ip(request)}", GLOBAL_RATE, 60):
        return JSONResponse({"detail": "Demasiadas solicitudes. Intenta en un minuto."}, status_code=429)
    # 4) Identificador de petición: une la respuesta del navegador con la línea del registro (sin datos personales).
    rid = secrets.token_hex(6)
    t0 = time.perf_counter()
    response = await call_next(request)
    ms = (time.perf_counter() - t0) * 1000
    response.headers["X-Request-ID"] = rid
    if request.url.path.startswith("/api/"):
        log.info("req=%s %s %s -> %s %.0fms", rid, request.method, request.url.path, response.status_code, ms)
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    if settings.is_prod:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


app.add_middleware(BodyLimit)  # se agrega al final para que sea el primero en actuar


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    return JSONResponse({"detail": "Datos no válidos. Revisa lo que escribiste e intenta de nuevo."}, status_code=422)


_HTTP_ES = {"Not Found": "No encontrado.", "Method Not Allowed": "Método no permitido.",
            "Unauthorized": "Inicia sesión.", "Forbidden": "No tienes permiso.", "Bad Request": "Solicitud no válida."}


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    """Mensajes propios (ya en español) se respetan; los genéricos en inglés se traducen."""
    detail = exc.detail if isinstance(exc.detail, str) else "Error."
    return JSONResponse({"detail": _HTTP_ES.get(detail, detail)}, status_code=exc.status_code,
                        headers=getattr(exc, "headers", None))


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
    debe_cambiar: bool = False


def current_user(request: Request) -> CurrentUser:
    token = request.cookies.get(COOKIE)
    if not token or len(token) > 100:
        raise HTTPException(401, "Inicia sesión.")
    th = token_hash(token)
    with db.session() as s:
        sess = s.get(db.AuthSession, th)
        if sess is None or db.as_utc(sess.expires_at) < datetime.now(UTC):
            raise HTTPException(401, "Tu sesión expiró. Inicia sesión de nuevo.")
        u = s.get(db.User, sess.user_id)
        if u is None:
            raise HTTPException(401, "Inicia sesión.")
        return CurrentUser(id=u.id, username=u.username, role=u.role, estudiante_id=u.estudiante_id, token_hash=th,
                           debe_cambiar=bool(u.debe_cambiar_clave))


def require(*roles: str):
    def dep(user: CurrentUser = Depends(current_user)) -> CurrentUser:
        if user.debe_cambiar:  # con clave temporal solo se puede crear la contraseña propia
            raise HTTPException(403, "Primero crea tu contraseña.")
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
        if u.locked_until and db.as_utc(u.locked_until) > now:
            raise HTTPException(423, "Cuenta bloqueada temporalmente por intentos fallidos.")
        if not verify_password(data.password, u.password_hash):
            u.failed_logins += 1
            if u.failed_logins >= 5:
                u.locked_until, u.failed_logins = now + timedelta(minutes=15), 0
                db.audit(s, u.username, "cuenta_bloqueada")
            s.commit()
            raise HTTPException(401, "Usuario o contraseña incorrectos.")
        if u.debe_cambiar_clave and u.clave_temporal_vence and db.as_utc(u.clave_temporal_vence) < now:
            raise HTTPException(401, "Tu clave temporal venció. Pide al administrador una nueva.")
        u.failed_logins, u.locked_until = 0, None
        s.query(db.AuthSession).filter(db.AuthSession.expires_at < now).delete()
        token, th = new_token()
        s.add(db.AuthSession(token_hash=th, user_id=u.id, expires_at=now + timedelta(hours=SESSION_HOURS)))
        db.audit(s, u.username, "login")
        s.commit()
        response.set_cookie(COOKIE, token, max_age=SESSION_HOURS * 3600, httponly=True, samesite="strict",
                            secure=settings.is_prod, path="/")
        return {"username": u.username, "role": u.role, "debe_cambiar": bool(u.debe_cambiar_clave)}


class ClaveIn(BaseModel):
    actual: str = Field(min_length=1, max_length=200)
    nueva: str = Field(min_length=12, max_length=200)


@app.post("/api/cambiar-clave")
def change_password(data: ClaveIn, user: CurrentUser = Depends(current_user)):
    from kallpa.pipeline import is_demo_account
    if is_demo_account(user.username):  # si no, cualquiera podría dejar afuera a los demás
        raise HTTPException(403, "La clave de las cuentas de demostración no se puede cambiar.")
    if data.nueva == data.actual:
        raise HTTPException(422, "La contraseña nueva debe ser distinta de la temporal.")
    if user.username.lower() in data.nueva.lower():
        raise HTTPException(422, "La contraseña no debe contener tu usuario.")
    with db.session() as s:
        u = s.get(db.User, user.id)
        if not verify_password(data.actual, u.password_hash):
            raise HTTPException(401, "La contraseña actual no es correcta.")
        u.password_hash = hash_password(data.nueva)
        u.debe_cambiar_clave, u.clave_temporal_vence = False, None
        # Se cierran las demás sesiones abiertas con la clave anterior.
        s.query(db.AuthSession).filter(db.AuthSession.user_id == u.id,
                                       db.AuthSession.token_hash != user.token_hash).delete()
        db.audit(s, u.username, "cambiar_clave")
        s.commit()
    return {"ok": True}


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
        for key in [k for k in _tutor_sessions if k.startswith(user.token_hash)]:
            _tutor_sessions.pop(key, None)
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@app.get("/api/sesion")
def session_status(request: Request):
    """Para la carga de la página: dice si hay sesión sin responder 401 (evita errores rojos en la consola)."""
    try:
        user = current_user(request)
    except HTTPException:
        return {"conectado": False}
    chain = settings.provider_chain()
    ia = ("groq" in chain and bool(settings.groq_api_key)) or "ollama" in chain
    return {"conectado": True, "username": user.username, "role": user.role, "estudiante_id": user.estudiante_id,
            "ia": ia, "debe_cambiar": user.debe_cambiar}


@app.get("/api/me")
def me(user: CurrentUser = Depends(current_user)):
    return {"username": user.username, "role": user.role, "estudiante_id": user.estudiante_id}


# --- Alumno -------------------------------------------------------------------------------------
def _student(estudiante_id: str | None):
    if not estudiante_id:
        return None
    with db.session() as s:
        return s.get(db.Student, estudiante_id)


def _refer(s, estudiante_id: str | None, nivel: str, motivo: str) -> None:
    """Deja un pedido de contacto. Si el alumno ya tiene uno igual sin atender, se renueva en vez de repetirlo:
    así nadie llena la lista ni tapa los pedidos de los demás."""
    r = s.scalar(select(db.WellbeingReferral).where(
        db.WellbeingReferral.estudiante_id == estudiante_id, db.WellbeingReferral.nivel == nivel,
        db.WellbeingReferral.estado == "abierta").limit(1)) if estudiante_id else None
    if r is None:
        s.add(db.WellbeingReferral(estudiante_id=estudiante_id, nivel=nivel, motivo=motivo[:120]))
    else:
        r.motivo, r.creado = motivo[:120], datetime.now(UTC)


SEMANA_DATOS = 8  # los datos de los alumnos son una foto de esta semana del ciclo (ver data/synth.py)
MEDIDAS = {"asistencia": "Asistencia", "entregas_pct": "Entregas"}
PEDIBLES = {"mentoria": "Pide una mentoría", "microayuda": "Pide una microayuda",
            "orientacion": "Pide orientación psicológica", "socioeconomica": "Pide la Beca Socioeconómica"}


def _pedidos(estudiante_id: str):
    return select(db.WellbeingReferral).where(db.WellbeingReferral.estudiante_id == estudiante_id,
                                              db.WellbeingReferral.nivel == "apoyo",
                                              db.WellbeingReferral.estado == "abierta")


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
        referral = out.get("crear_derivacion")
        if referral:  # solo con consentimiento del alumno, o en crisis (y el mensaje lo dice)
            _refer(s, user.estudiante_id, referral["nivel"], referral.get("motivo", ""))
            db.audit(s, "sistema", "derivacion_bienestar", user.estudiante_id, {"nivel": referral["nivel"]})
        if out.get("agente") == "tutor" and out.get("tema") not in {None, "fuera_de_tema", "bienestar"}:
            s.add(db.TutorEvent(tema=str(out["tema"])[:80], nivel=int(out.get("nivel", 1)),
                                proveedor=str(out.get("proveedor", "offline"))[:20],
                                codigo_quitado=int(out.get("filtros", {}).get("codigo_quitado", 0)),
                                pidio_solucion=guards.asks_solution(data.mensaje)))
        s.commit()
    keys = ["respuesta", "agente", "fuentes", "proveedor", "nivel", "nivel_nombre", "tema", "derivacion_humana",
            "filtros", "enrutamiento", "ir_a_tutor"]
    result = {k: out[k] for k in keys if k in out}
    result["aviso_bienestar"] = bool(referral)
    if referral:
        result["aviso_a"] = "tu consejero" if referral.get("nivel") == "retencion" else "Bienestar Universitario"
    return result


@app.get("/api/alumno/resumen")
def student_summary(user: CurrentUser = Depends(require("alumno"))):
    import pandas as pd
    st = _student(user.estudiante_id)
    if st is None:
        raise HTTPException(404, "No hay datos de alumno vinculados a esta cuenta.")
    avance = Assistant.avance(pd.Series(st.datos))
    with db.session() as s:
        caso = s.scalar(select(db.Case).where(db.Case.estudiante_id == st.estudiante_id))
        motivos = set(s.scalars(_pedidos(st.estudiante_id).with_only_columns(db.WellbeingReferral.motivo)).all())
    pedidos = [k for k, texto in PEDIBLES.items() if texto in motivos]
    d = st.datos
    apoyo = None
    if caso is not None and caso.estado == "aprobado" and caso.apoyo in CATALOG:
        sup = CATALOG[caso.apoyo]
        apoyo = {"nombre": sup.nombre, "que_es": sup.que_es}
    return {
        "estudiante_id": st.estudiante_id, "carrera": d["carrera"], "ciclo": d["ciclo_actual"],
        "creditos": [d["creditos_aprobados"], d["creditos_carrera"]], "pendientes": avance.get("pendientes", []),
        "checkin_pendiente": bool(caso and caso.checkin == "pendiente"),
        "checkin_respuesta": caso.checkin if caso and caso.checkin in {"bien", "ayuda", "hablar"} else None,
        "apoyo_aprobado": apoyo,
        "bienvenida": d["ciclo_actual"] <= 2,
        "semana": SEMANA_DATOS,
        "primer_ciclo": bool(d.get("sin_historial")),
        "medidas": [{"nombre": n, "costumbre": round(d[f"base_{k}"]), "ahora": round(d[k])}
                    for k, n in MEDIDAS.items() if d.get(k) is not None and d.get(f"base_{k}") is not None],
        "apoyos_pedidos": pedidos,
    }


class ApoyoPedidoIn(BaseModel):
    apoyo: Literal["mentoria", "microayuda", "orientacion", "socioeconomica"]
    pedir: bool = True  # False = cancelar


@app.post("/api/alumno/apoyos")
def request_support(data: ApoyoPedidoIn, user: CurrentUser = Depends(require("alumno"))):
    """El alumno pide un apoyo por su cuenta: le llega al consejero, que es quien responde."""
    if not user.estudiante_id:
        raise HTTPException(404, "No hay datos de alumno vinculados a esta cuenta.")
    if not limiter.allow(f"apoyo:{user.id}", 20, 60):
        raise HTTPException(429, "Vas muy rápido. Espera un momento.")
    with db.session() as s:
        r = s.scalar(_pedidos(user.estudiante_id).where(db.WellbeingReferral.motivo == PEDIBLES[data.apoyo]).limit(1))
        if data.pedir and r is None:
            s.add(db.WellbeingReferral(estudiante_id=user.estudiante_id, nivel="apoyo", motivo=PEDIBLES[data.apoyo]))
        elif not data.pedir and r is not None:
            r.estado = "cancelada"
        else:
            return {"ok": True}
        db.audit(s, user.username, "apoyo_pedido" if data.pedir else "apoyo_cancelado", user.estudiante_id,
                 {"apoyo": data.apoyo})
        s.commit()
    return {"ok": True}


@app.get("/api/alumno/becas")
def student_scholarships(user: CurrentUser = Depends(require("alumno"))):
    import pandas as pd
    st = _student(user.estudiante_id)
    if st is None:
        raise HTTPException(404, "No hay datos de alumno vinculados a esta cuenta.")
    m = becas.match(pd.Series(st.datos))
    slim = lambda b: {k: b[k] for k in ("id", "nombre", "origen", "cubre", "razon", "url")}  # noqa: E731
    return {k: [slim(b) for b in v] for k, v in m.items()} | {"verificado": becas.VERIFICADO}


class CheckinIn(BaseModel):
    respuesta: Literal["bien", "ayuda", "hablar"]


@app.post("/api/alumno/checkin")
def student_checkin(data: CheckinIn, user: CurrentUser = Depends(require("alumno"))):
    with db.session() as s:
        caso = s.scalar(select(db.Case).where(db.Case.estudiante_id == user.estudiante_id))
        if caso is None:
            raise HTTPException(404, "No hay nada pendiente.")
        caso.checkin, caso.actualizado = data.respuesta, datetime.now(UTC)
        if data.respuesta == "hablar":  # pidió explícitamente hablar con una persona
            _refer(s, user.estudiante_id, "solicitada", "Pidió hablar con alguien en el check-in")
        elif data.respuesta == "ayuda":  # sin esto, un caso ya aprobado no volvería a verse
            _refer(s, user.estudiante_id, "ayuda", "Pidió ayuda en el check-in")
        db.audit(s, user.username, "checkin", user.estudiante_id, {"respuesta": data.respuesta})
        s.commit()
    msg = {"bien": "¡Qué bueno! Si algo cambia, aquí estamos.",
           "ayuda": "Gracias por contarnos. Una persona de Bienestar revisará tu caso esta semana.",
           "hablar": "Listo, avisamos a Bienestar: una persona te contactará esta semana."}
    return {"mensaje": msg[data.respuesta]}


# --- Tutor de Programación (pestaña propia, un tutor por curso) -------------------------------------
CursoId = Annotated[str, Field(min_length=2, max_length=20, pattern=r"^[A-Za-z0-9_-]+$")]


@app.get("/api/cursos")
def list_courses(user: CurrentUser = Depends(require("alumno", "docente", "admin"))):
    with db.session() as s:
        q = select(db.Course)
        if user.role == "docente":
            q = q.where(db.Course.docente == user.username)
        rows = s.scalars(q.order_by(db.Course.id)).all()
        return [{"id": c.id, "nombre": c.nombre, "docente": c.docente} for c in rows]


class TutorIn(BaseModel):
    curso_id: CursoId
    mensaje: str = Field(min_length=1, max_length=2000)
    codigo: str = Field(default="", max_length=4000)


@app.post("/api/tutor/chat")
def tutor_chat(data: TutorIn, user: CurrentUser = Depends(require("alumno"))):
    if not limiter.allow(f"chat:{user.id}", 20, 60):
        raise HTTPException(429, "Vas muy rápido. Espera un momento antes de enviar otro mensaje.")
    tutor = courses.get_tutor(data.curso_id)
    if tutor is None:
        raise HTTPException(404, "Ese curso no existe o aún no tiene material.")
    key = f"{user.token_hash}:{data.curso_id}"
    with _chat_lock:
        sess = _tutor_sessions.pop(key, None) or TutorSession()
        _tutor_sessions[key] = sess
        while len(_tutor_sessions) > 2000:
            _tutor_sessions.popitem(last=False)
    out = tutor.respond(data.mensaje, sess, code=data.codigo)
    with db.session() as s:
        referral = out.get("crear_derivacion")
        if referral:  # crisis detectada también en el tutor
            _refer(s, user.estudiante_id, referral["nivel"], referral.get("motivo", ""))
            db.audit(s, "sistema", "derivacion_bienestar", user.estudiante_id, {"nivel": referral["nivel"]})
        if out.get("tema") not in {None, "fuera_de_tema", "bienestar"}:
            s.add(db.TutorEvent(tema=str(out["tema"])[:80], nivel=int(out.get("nivel", 1)), curso_id=data.curso_id,
                                proveedor=str(out.get("proveedor", "offline"))[:20],
                                codigo_quitado=int(out.get("filtros", {}).get("codigo_quitado", 0)),
                                pidio_solucion=guards.asks_solution(data.mensaje)))
        s.commit()
    keys = ["respuesta", "agente", "fuentes", "proveedor", "nivel", "nivel_nombre", "paso", "silabo", "tema", "filtros",
            "revision"]
    result = {k: out[k] for k in keys if k in out}
    result["aviso_bienestar"] = bool(referral)
    if referral:
        result["aviso_a"] = "tu consejero" if referral.get("nivel") == "retencion" else "Bienestar Universitario"
    return result


class TutorNuevoIn(BaseModel):
    curso_id: CursoId


@app.post("/api/tutor/nuevo")
def tutor_restart(data: TutorNuevoIn, user: CurrentUser = Depends(require("alumno"))):
    """Empieza otro ejercicio: el tutor olvida el anterior y vuelve al primer paso."""
    with _chat_lock:
        _tutor_sessions.pop(f"{user.token_hash}:{data.curso_id}", None)
    return {"ok": True}


class DefenseStart(BaseModel):
    curso_id: CursoId
    ejercicio: str = Field(min_length=3, max_length=120)
    codigo: str = Field(min_length=10, max_length=defense.MAX_CODE)


@app.post("/api/tutor/defensa")
def defense_start(data: DefenseStart, user: CurrentUser = Depends(require("alumno"))):
    if not limiter.allow(f"defensa:{user.id}", 6, 60):
        raise HTTPException(429, "Espera un momento antes de iniciar otra defensa.")
    with db.session() as s:
        if s.get(db.Course, data.curso_id) is None:
            raise HTTPException(404, "Curso no encontrado.")
    preguntas, provider = defense.make_questions(data.ejercicio, data.codigo)
    with db.session() as s:
        d = db.Defense(estudiante_id=user.estudiante_id, curso_id=data.curso_id, ejercicio=data.ejercicio.strip(),
                       codigo=data.codigo, preguntas=preguntas, proveedor=provider[:20])
        s.add(d)
        db.audit(s, user.username, "defensa_iniciada", user.estudiante_id, {"curso": data.curso_id})
        s.commit()
        tipos = defense.plan(defense.analyze(data.codigo))
        return {"id": d.id, "preguntas": preguntas, "proveedor": provider, "tipos": tipos,
                "tipos_texto": [defense.TIPOS[x] for x in tipos]}


class DefenseAnswers(BaseModel):
    respuestas: list[str] = Field(min_length=3, max_length=3)


@app.post("/api/tutor/defensa/{def_id}/respuestas")
def defense_answer(def_id: int, data: DefenseAnswers, user: CurrentUser = Depends(require("alumno"))):
    answers = [a.strip()[:1500] for a in data.respuestas]
    with db.session() as s:
        d = s.get(db.Defense, def_id)
        if d is None or d.estudiante_id != user.estudiante_id:
            raise HTTPException(404, "Defensa no encontrada.")
        if d.respuestas is not None:
            raise HTTPException(409, "Ya respondiste esta defensa.")
        code, questions = d.codigo, list(d.preguntas)
    evaluation, overall, provider = defense.evaluate(code, questions, answers)
    with db.session() as s:
        d = s.get(db.Defense, def_id)
        d.respuestas, d.evaluacion, d.nivel_global = answers, evaluation, overall
        d.proveedor = (d.proveedor if provider == "offline" else provider)[:20]
        db.audit(s, user.username, "defensa_respondida", user.estudiante_id, {"nivel": overall})
        s.commit()
    estado, mensaje = defense.verdict(evaluation, overall, defense.plan(defense.analyze(code)))
    return {"evaluacion": evaluation, "nivel_global": overall, "estado": estado, "mensaje": mensaje}


# --- Docente: material del curso y defensas -------------------------------------------------------
def _own_course(s, curso_id: str, user: CurrentUser) -> db.Course:
    c = s.get(db.Course, curso_id)
    if c is None or (user.role != "admin" and c.docente != user.username):
        raise HTTPException(404, "Curso no encontrado.")
    return c


@app.get("/api/docente/materiales")
def list_materials(curso_id: str, user: CurrentUser = Depends(require("docente", "admin"))):
    with db.session() as s:
        _own_course(s, curso_id, user)
        rows = s.scalars(select(db.Material).where(db.Material.curso_id == curso_id, db.Material.activo.is_(True))
                         .order_by(db.Material.creado.desc())).all()
        return {"base": curso_id == courses.DEFAULT_COURSE["id"],
                "materiales": [{"id": m.id, "titulo": m.titulo, "caracteres": len(m.contenido),
                                "subido_por": m.subido_por, "creado": db.as_utc(m.creado).isoformat()} for m in rows]}


class MaterialIn(BaseModel):
    curso_id: CursoId
    titulo: str = Field(min_length=3, max_length=120)
    contenido: str = Field(min_length=courses.MIN_MATERIAL, max_length=courses.MAX_MATERIAL)


@app.post("/api/docente/materiales")
def upload_material(data: MaterialIn, user: CurrentUser = Depends(require("docente", "admin"))):
    try:
        titulo, contenido = courses.clean_material(data.titulo, data.contenido)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    with db.session() as s:
        _own_course(s, data.curso_id, user)
        m = db.Material(curso_id=data.curso_id, titulo=titulo, contenido=contenido, subido_por=user.username)
        s.add(m)
        db.audit(s, user.username, "material_subido", data.curso_id, {"titulo": titulo, "caracteres": len(contenido)})
        s.commit()
        return {"id": m.id, "secciones": len(courses.parse_markdown(contenido, titulo, "nuevo"))}


class MaterialPdfIn(BaseModel):
    curso_id: CursoId
    titulo: str = Field(min_length=3, max_length=120)
    pdf_base64: str = Field(min_length=100, max_length=14_500_000)   # ≈ 10 MB de PDF


@app.post("/api/docente/materiales/pdf")
def upload_material_pdf(data: MaterialPdfIn, user: CurrentUser = Depends(require("docente", "admin"))):
    """El docente sube un PDF (sílabo, guía): se extrae solo su texto y el tutor lo cita con su página."""
    import base64
    import binascii

    from kallpa.tutor import pdf_text
    if not limiter.allow(f"pdf:{user.id}", 10, 60):
        raise HTTPException(429, "Demasiadas subidas seguidas. Espera un minuto.")
    try:
        raw = base64.b64decode(data.pdf_base64, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(400, "El archivo llegó dañado. Vuelve a intentarlo.") from None
    try:
        texto, paginas = pdf_text.extract(raw, data.titulo.strip())
        titulo, contenido = courses.clean_material(data.titulo, texto[: courses.MAX_MATERIAL])
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    with db.session() as s:
        _own_course(s, data.curso_id, user)
        m = db.Material(curso_id=data.curso_id, titulo=titulo, contenido=contenido, subido_por=user.username)
        s.add(m)
        db.audit(s, user.username, "material_subido", data.curso_id,
                 {"titulo": titulo, "caracteres": len(contenido), "formato": "pdf", "paginas": paginas})
        s.commit()
        return {"id": m.id, "paginas": paginas, "secciones": len(courses.parse_markdown(contenido, titulo, "nuevo")),
                "recortado": len(texto) > courses.MAX_MATERIAL}


@app.post("/api/docente/materiales/{mat_id}/quitar")
def remove_material(mat_id: int, user: CurrentUser = Depends(require("docente", "admin"))):
    with db.session() as s:
        m = s.get(db.Material, mat_id)
        if m is None:
            raise HTTPException(404, "Material no encontrado.")
        _own_course(s, m.curso_id, user)
        m.activo = False
        db.audit(s, user.username, "material_quitado", m.curso_id, {"material": mat_id})
        s.commit()
    return {"ok": True}


@app.get("/api/docente/defensas")
def list_defenses(curso_id: str, user: CurrentUser = Depends(require("docente", "admin"))):
    with db.session() as s:
        _own_course(s, curso_id, user)
        rows = s.scalars(select(db.Defense).where(db.Defense.curso_id == curso_id, db.Defense.respuestas.is_not(None))
                         .order_by(db.Defense.creado.desc()).limit(50)).all()
        return [{"id": d.id, "estudiante_id": d.estudiante_id, "ejercicio": d.ejercicio, "nivel": d.nivel_global,
                 "creado": db.as_utc(d.creado).isoformat()} for d in rows]


@app.get("/api/docente/defensas/{def_id}")
def defense_detail(def_id: int, user: CurrentUser = Depends(require("docente", "admin"))):
    with db.session() as s:
        d = s.get(db.Defense, def_id)
        if d is None:
            raise HTTPException(404, "Defensa no encontrada.")
        _own_course(s, d.curso_id, user)
        db.audit(s, user.username, "defensa_vista", d.estudiante_id, {"defensa": def_id})
        s.commit()
        return {"id": d.id, "estudiante_id": d.estudiante_id, "ejercicio": d.ejercicio, "codigo": d.codigo,
                "preguntas": d.preguntas, "respuestas": d.respuestas, "evaluacion": d.evaluacion,
                "nivel": d.nivel_global, "proveedor": d.proveedor}


# --- Consejero ----------------------------------------------------------------------------------
APOYOS_FILTRO = Literal["todos", "microayuda", "mentoria", "bienvenida", "recordatorio", "ninguno"]


def _case_dict(c, st) -> dict:
    d = st.datos
    # La caída más grande frente a su costumbre, para mostrarla como barras.
    caidas = [(d[f"base_{k}"] - d[k], n, d[f"base_{k}"], d[k]) for k, n in MEDIDAS.items()
              if d.get(k) is not None and d.get(f"base_{k}") is not None]
    baja = max(caidas, default=(0, "", 0, 0))
    return {
        "medida": {"nombre": baja[1], "costumbre": round(baja[2]), "ahora": round(baja[3])} if baja[0] >= 5 else None,
        "id": c.id, "estudiante_id": st.estudiante_id, "carrera": d["carrera"], "ciclo": d["ciclo_actual"],
        "riesgo": round(st.riesgo, 3), "alerta": st.alerta, "motivos": st.motivos, "aclaraciones": st.aclaraciones,
        "apoyo": c.apoyo, "apoyo_nombre": CATALOG[c.apoyo].nombre if c.apoyo in CATALOG else "Sin apoyo del catálogo",
        "referencia": CATALOG[c.apoyo].referencia if c.apoyo in CATALOG else "",
        "con_recordatorio": c.con_recordatorio, "explicacion": c.explicacion,
        "becas_sugeridas": becas.suggestions_for_case(st.motivos, d),
        "beneficio_estimado": round(c.beneficio_estimado, 3), "costo_soles": c.costo_soles,
        "estado": c.estado, "checkin": c.checkin, "nota": c.nota, "decidido_por": c.decidido_por,
    }


def _summary(s) -> dict:
    totals = s.execute(select(db.Case.estado, func.count(), func.sum(db.Case.costo_soles)).group_by(db.Case.estado)).all()
    pending_rec = s.scalar(select(func.count()).where(db.Case.estado == "propuesto",
                                                      db.Case.apoyo == "recordatorio")) or 0
    resumen = {e: {"casos": n, "soles": round(t or 0, 2)} for e, n, t in totals}
    resumen["recordatorios_por_aprobar"] = pending_rec
    # Presupuesto por tipo de apoyo (aprobado + propuesto), para la barra del consejero.
    por_apoyo = s.execute(select(db.Case.apoyo, func.sum(db.Case.costo_soles))
                          .where(db.Case.estado.in_(["propuesto", "aprobado"])).group_by(db.Case.apoyo)).all()
    resumen["por_apoyo"] = {a: round(t or 0, 2) for a, t in por_apoyo if (t or 0) > 0}
    resumen["presupuesto"] = Budget().soles
    return resumen


@app.get("/api/consejero/casos")
def counselor_cases(estado: Literal["propuesto", "aprobado", "rechazado", "todos"] = "propuesto",
                    apoyo: APOYOS_FILTRO = "todos", limite: int = 50, desde: int = 0,
                    user: CurrentUser = Depends(require("consejero", "admin"))):
    limite, desde = max(1, min(limite, 200)), max(0, desde)
    # Primero quien pidió ayuda o hablar en el check-in; luego alertas; luego mayor beneficio y riesgo.
    pidio = case((db.Case.checkin.in_(["hablar", "ayuda"]), 0), else_=1)
    with db.session() as s:
        q = select(db.Case, db.Student).join(db.Student, db.Case.estudiante_id == db.Student.estudiante_id)
        cq = select(func.count()).select_from(db.Case)
        if estado != "todos":
            q, cq = q.where(db.Case.estado == estado), cq.where(db.Case.estado == estado)
        if apoyo != "todos":
            q, cq = q.where(db.Case.apoyo == apoyo), cq.where(db.Case.apoyo == apoyo)
        rows = s.execute(q.order_by(pidio, db.Student.alerta.desc(), db.Case.beneficio_estimado.desc(),
                                    db.Student.riesgo.desc(), db.Case.id).offset(desde).limit(limite)).all()
        total = s.scalar(cq) or 0
        resumen = _summary(s)
    return {"casos": [_case_dict(c, st) for c, st in rows], "total": total, "desde": desde, "resumen": resumen}


class DecisionIn(BaseModel):
    decision: Literal["aprobado", "rechazado", "propuesto"]  # "propuesto" = deshacer
    nota: str = Field(default="", max_length=500)


@app.post("/api/consejero/casos/{case_id}/decision")
def counselor_decision(case_id: int, data: DecisionIn, user: CurrentUser = Depends(require("consejero", "admin"))):
    with db.session() as s:
        c = s.get(db.Case, case_id)
        if c is None:
            raise HTTPException(404, "Caso no encontrado.")
        undo = data.decision == "propuesto"
        c.estado = data.decision
        c.decidido_por = None if undo else user.username
        if not undo:
            c.nota = data.nota.strip() or None
        c.actualizado = datetime.now(UTC)
        db.audit(s, user.username, "caso_deshecho" if undo else f"caso_{data.decision}", c.estudiante_id,
                 {"caso": case_id, "apoyo": c.apoyo})
        s.commit()
        return {"ok": True, "resumen": _summary(s)}


@app.post("/api/consejero/casos/aprobar-recordatorios")
def approve_reminders(user: CurrentUser = Depends(require("consejero", "admin"))):
    """Los recordatorios cuestan ~S/ 1 y solo avisan de un trámite: se pueden aprobar en bloque."""
    with db.session() as s:
        n = s.query(db.Case).filter(db.Case.estado == "propuesto", db.Case.apoyo == "recordatorio").update(
            {db.Case.estado: "aprobado", db.Case.decidido_por: user.username,
             db.Case.actualizado: datetime.now(UTC)}, synchronize_session=False)
        db.audit(s, user.username, "recordatorios_aprobados_en_bloque", detalle={"casos": n})
        s.commit()
        return {"aprobados": n, "resumen": _summary(s)}


NIVEL_TEXTO = {"crisis": "URGENTE · crisis", "solicitada": "Pidió que lo contacten", "ayuda": "Pidió ayuda",
               "apoyo": "Pide un apoyo", "retencion": "Piensa dejar la carrera",
               "malestar": "Malestar (registro anterior)"}


@app.get("/api/consejero/derivaciones")
def referrals(user: CurrentUser = Depends(require("consejero", "admin"))):
    urgent = case((db.WellbeingReferral.nivel == "crisis", 0), else_=1)
    with db.session() as s:
        rows = s.scalars(select(db.WellbeingReferral).where(db.WellbeingReferral.estado == "abierta")
                         .order_by(urgent, db.WellbeingReferral.creado.desc()).limit(500)).all()
        return [{"id": r.id, "estudiante_id": r.estudiante_id, "nivel": r.nivel,
                 "nivel_texto": NIVEL_TEXTO.get(r.nivel, r.nivel), "motivo": r.motivo, "estado": r.estado,
                 "creado": db.as_utc(r.creado).isoformat()} for r in rows]


@app.post("/api/consejero/derivaciones/{ref_id}/atender")
def attend_referral(ref_id: int, user: CurrentUser = Depends(require("consejero", "admin"))):
    with db.session() as s:
        r = s.get(db.WellbeingReferral, ref_id)
        if r is None:
            raise HTTPException(404, "Derivación no encontrada.")
        r.estado, r.atendido_por = "atendida", user.username
        db.audit(s, user.username, "derivacion_atendida", r.estudiante_id, {"derivacion": ref_id})
        s.commit()
    return {"ok": True}


# --- Docente -----------------------------------------------------------------------------------
NO_TEMAS = {"manipulacion", "fuera_de_tema", "bienestar"}
TEMA_TEXTO = {"fuera_del_material": "Fuera del material del curso (revisa si falta un tema)"}


@app.get("/api/docente/tablero")
def teacher_dashboard(incluir_ejemplos: bool = True, user: CurrentUser = Depends(require("docente", "admin"))):
    """Solo datos agregados: el docente nunca ve las conversaciones de los alumnos."""
    with db.session() as s:
        base = select(db.TutorEvent.tema, func.count()).group_by(db.TutorEvent.tema)
        filt = [] if incluir_ejemplos else [db.TutorEvent.proveedor != "simulado"]
        rows = s.execute(base.where(*filt)).all()
        manip = sum(n for t, n in rows if t == "manipulacion")
        rows = [(t, n) for t, n in rows if t not in NO_TEMAS]
        total = sum(n for _, n in rows)
        sol = s.scalar(select(func.count()).where(db.TutorEvent.pidio_solucion.is_(True), *filt)) or 0
        quit_ = s.scalar(select(func.sum(db.TutorEvent.codigo_quitado)).where(*filt)) or 0
        sim = s.scalar(select(func.count()).where(db.TutorEvent.proveedor == "simulado")) or 0
    temas = sorted(({"tema": TEMA_TEXTO.get(t, t), "consultas": n, "porcentaje": round(100 * n / max(total, 1), 1)} for t, n in rows),
                   key=lambda x: -x["consultas"])
    return {"total": total, "temas": temas, "pidieron_solucion_pct": round(100 * sol / max(total, 1), 1),
            "bloques_quitados": int(quit_), "intentos_manipulacion": manip, "eventos_simulados": sim,
            "incluye_ejemplos": incluir_ejemplos}


# --- Admin -------------------------------------------------------------------------------------
@app.get("/api/admin/auditoria")
def audit_log(user: CurrentUser = Depends(require("admin"))):
    with db.session() as s:
        rows = s.scalars(select(db.AuditLog).order_by(db.AuditLog.creado.desc()).limit(100)).all()
        return [{"actor": r.actor, "accion": r.accion, "objetivo": r.objetivo, "creado": db.as_utc(r.creado).isoformat()}
                for r in rows]


@app.get("/api/admin/evaluacion")
def evaluation(user: CurrentUser = Depends(require("admin", "consejero", "docente"))):
    path = REPORTS / "evaluacion.json"
    if not path.is_file():
        # Una instalación nueva aún no corrió la evaluación: se avisa sin error para que la página no se rompa.
        return {"disponible": False, "mensaje": "Aún no hay evaluación. Ejecuta: python -m kallpa.cli evaluate"}
    import json
    return {"disponible": True, **json.loads(path.read_text("utf-8"))}


# --- Usuarios (admin) --------------------------------------------------------------------------
class NuevoUsuarioIn(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    role: Literal["alumno", "consejero", "docente", "admin"]
    carrera: str | None = Field(default=None, max_length=60)


@app.get("/api/admin/usuarios")
def list_users(user: CurrentUser = Depends(require("admin"))):
    from kallpa.data.synth import CARRERAS
    now = datetime.now(UTC)
    with db.session() as s:
        rows = s.scalars(select(db.User).order_by(db.User.id.desc()).limit(300)).all()
        out = [{"username": u.username, "role": u.role, "estudiante_id": u.estudiante_id,
                "estado": ("bloqueada" if u.locked_until and db.as_utc(u.locked_until) > now else
                           "clave vencida" if u.debe_cambiar_clave and u.clave_temporal_vence
                           and db.as_utc(u.clave_temporal_vence) < now else
                           "debe crear su contraseña" if u.debe_cambiar_clave else "activa")} for u in rows]
    return {"usuarios": out, "carreras": sorted(CARRERAS)}


@app.post("/api/admin/usuarios")
def create_user(data: NuevoUsuarioIn, user: CurrentUser = Depends(require("admin"))):
    from kallpa import accounts
    with db.session() as s:
        try:
            u, clave = accounts.create_account(s, user.username, data.username, data.role, data.carrera)
        except LookupError as e:
            raise HTTPException(409, str(e)) from None
        except ValueError as e:
            raise HTTPException(422, str(e)) from None
        s.commit()
        out = {"username": u.username, "role": u.role, "estudiante_id": u.estudiante_id}
    # La clave temporal se muestra UNA sola vez y nunca se guarda en claro ni en la auditoría.
    return {**out, "clave_temporal": clave, "vence_horas": accounts.TEMP_HOURS}


@app.post("/api/admin/usuarios/{username}/restablecer")
def reset_user(username: Annotated[str, Field(max_length=40)], user: CurrentUser = Depends(require("admin"))):
    from kallpa import accounts
    if username == user.username:
        raise HTTPException(422, "Para tu propia cuenta usa «Cambiar mi contraseña».")
    with db.session() as s:
        try:
            clave = accounts.reset_password(s, user.username, username)
        except LookupError as e:
            raise HTTPException(404, str(e)) from None
        s.commit()
    return {"username": username, "clave_temporal": clave, "vence_horas": accounts.TEMP_HOURS}


# --- Páginas -----------------------------------------------------------------------------------
STARTED = time.time()


@app.api_route("/health", methods=["GET", "HEAD"])
def health():
    return {"ok": True}


@app.get("/api/admin/salud")
def system_health(user: CurrentUser = Depends(require("admin"))):
    """Estado del sistema para el administrador: base de datos, IA y versión desplegada (sin datos personales)."""
    t0 = time.perf_counter()
    try:
        with db.session() as s:
            s.execute(select(1))
        db_ok, db_ms = True, round((time.perf_counter() - t0) * 1000)
    except Exception:  # noqa: BLE001 - se informa como caída, sin detalles internos
        db_ok, db_ms = False, None
    with db.session() as s:
        por_proveedor = dict(s.execute(select(db.TutorEvent.proveedor, func.count()).group_by(db.TutorEvent.proveedor)).all())
    chain = settings.provider_chain()
    return {
        "version": (os.getenv("RENDER_GIT_COMMIT") or "local")[:7],
        "entorno": "producción" if settings.is_prod else "desarrollo",
        "activo_hace_min": round((time.time() - STARTED) / 60),
        "base_de_datos": {"ok": db_ok, "ms": db_ms, "tipo": "Postgres" if "postgres" in settings.database_url else "SQLite"},
        "ia": {"cadena": chain, "groq_configurado": bool(settings.groq_api_key), "modelo": settings.groq_model,
               "llamadas": llm.STATS.snapshot()},
        "tutor_por_proveedor": por_proveedor,
    }


# --- Reporte exportable (admin) ------------------------------------------------------------------
def _count_tests() -> dict:
    """Cuenta las pruebas automáticas del repositorio (funciones test_*), por tipo."""
    import re
    root = Path(__file__).resolve().parents[2] / "tests"
    out = {"internas": 0, "navegador": 0}
    if root.is_dir():
        for f in root.rglob("test_*.py"):
            n = len(re.findall(r"^def test_", f.read_text("utf-8", errors="ignore"), re.M))
            out["navegador" if "e2e" in f.parts else "internas"] += n
    return out


@app.get("/api/admin/reporte")
def report(user: CurrentUser = Depends(require("admin"))):
    """Todo lo que el reporte exportable necesita: resultados medidos, datos vivos de la base y evidencias.
    Sin datos personales: alumnos solo como conteos."""
    import json
    ev_path = REPORTS / "evaluacion.json"
    ev = json.loads(ev_path.read_text("utf-8")) if ev_path.is_file() else {}
    with db.session() as s:
        riesgos = s.scalars(select(db.Student.riesgo)).all()
        alertas = s.scalar(select(func.count()).select_from(db.Student).where(db.Student.alerta.is_(True))) or 0
        casos = dict(s.execute(select(db.Case.estado, func.count()).group_by(db.Case.estado)).all())
        gasto = dict(s.execute(select(db.Case.estado, func.sum(db.Case.costo_soles)).group_by(db.Case.estado)).all())
        apoyos = dict(s.execute(select(db.Case.apoyo, func.count()).where(db.Case.estado == "aprobado")
                                .group_by(db.Case.apoyo)).all())
        deriv = dict(s.execute(select(db.WellbeingReferral.estado, func.count())
                               .group_by(db.WellbeingReferral.estado)).all())
        desde = datetime.now(UTC) - timedelta(days=30)
        acciones = dict(s.execute(select(db.AuditLog.accion, func.count()).where(db.AuditLog.creado >= desde)
                                  .group_by(db.AuditLog.accion)).all())
        defensas = dict(s.execute(select(db.Defense.nivel_global, func.count()).group_by(db.Defense.nivel_global)).all())
    hist = [0] * 20
    for r in riesgos:
        hist[min(19, int(float(r) * 20))] += 1
    health = system_health(user)
    reg_path = Path(__file__).resolve().parents[2] / "artifacts" / "entrenamiento.json"
    entrenamiento = json.loads(reg_path.read_text("utf-8")) if reg_path.is_file() else None
    return {
        "generado": datetime.now(UTC).isoformat(),
        "evaluacion": {k: ev.get(k) for k in ("deteccion", "apoyos", "tutor", "datos_reales", "oulad", "tutor_real")},
        "vivo": {
            "alumnos": len(riesgos), "con_alerta": alertas,
            "riesgo_histograma": [{"desde": 5 * i, "hasta": 5 * i + 5, "alumnos": n} for i, n in enumerate(hist)],
            "casos_por_estado": casos, "soles_por_estado": {k: round(v or 0, 2) for k, v in gasto.items()},
            "presupuesto": Budget().soles, "apoyos_aprobados": apoyos, "derivaciones": deriv,
            "defensas": {str(k or "sin_responder"): v for k, v in defensas.items()},
        },
        "evidencias": {
            "version": health["version"], "entorno": health["entorno"], "base_de_datos": health["base_de_datos"],
            "ia": {k: health["ia"][k] for k in ("cadena", "groq_configurado", "modelo")},
            "pruebas": _count_tests(), "auditoria_30_dias": acciones, "entrenamiento": entrenamiento,
        },
    }


app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return FileResponse(STATIC / "favicon.svg", media_type="image/svg+xml")


@app.api_route("/", methods=["GET", "HEAD"])
def index():
    """La web (código en web/, compilada en static/nueva)."""
    return FileResponse(STATIC / "nueva" / "index.html")


@app.api_route("/sistema", methods=["GET", "HEAD"], include_in_schema=False)
def system_page():
    """Dirección de la interfaz anterior: hoy todo vive en la misma web."""
    return RedirectResponse("/#/ingresar", status_code=307)


@app.get("/reporte", include_in_schema=False)
def report_page():
    return RedirectResponse("/#/reportes", status_code=307)
