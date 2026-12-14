"""Entrenamiento y carga de datos: lo que corre en GitHub Actions, en Render al desplegar y en tu PC."""
from __future__ import annotations

import json
import logging

import numpy as np
import pandas as pd
from sqlalchemy import func, select

from kallpa import db
from kallpa.config import ARTIFACTS, get_settings
from kallpa.data import synth
from kallpa.detect import baselines
from kallpa.detect import model as risk_model
from kallpa.detect.features import build_features
from kallpa.support import uplift
from kallpa.support.allocate import allocate
from kallpa.web.security import MIN_PASSWORD, hash_password, verify_password

log = logging.getLogger("kallpa.pipeline")
DATA = synth.DATA_DIR


def train() -> dict:
    """Genera datos simulados y entrena: riesgo (calibrado), uplift por apoyo y la base EduAgent."""
    data = synth.generate()
    feats = build_features(data["historico"], data["historial_ciclos"])
    risk = risk_model.train_risk(feats)
    risk_model.save(risk)
    up = uplift.train_uplift(feats)
    uplift.save(up)
    from kallpa import artifacts_io
    artifacts_io.save(baselines.train_eduagent(feats), "eduagent")
    info = {"filas_entrenamiento": len(feats), "tasa_abandono": round(float(feats["abandono"].mean()), 4)}
    (ARTIFACTS / "entrenamiento.json").write_text(json.dumps(info, indent=2), "utf-8")
    return info


def score_active() -> pd.DataFrame:
    """Riesgo, motivos, uplift y apoyo recomendado para los alumnos activos (sin la verdad oculta)."""
    activos = pd.read_csv(DATA / "activos_publico.csv")
    hist = pd.read_csv(DATA / "historial_ciclos.csv")
    feats = build_features(activos, hist)
    model = risk_model.load()
    prob = risk_model.predict_risk(model["model"], feats)
    scored = risk_model.alerts(feats, prob, model["threshold"])
    up = uplift.predict_uplift(uplift.load(), feats, risk=prob)
    plan = allocate(feats, up, risk=prob)
    out = pd.concat([scored, up, plan], axis=1)
    out.attrs["gasto_total"] = plan.attrs.get("gasto_total", 0)
    return out


PUBLIC_COLS = [
    "estudiante_id", "carrera", "turno", "ciclo_actual", "creditos_aprobados", "creditos_carrera", "avance_pct",
    "asistencia", "base_asistencia", "lms_semanal", "base_lms_semanal", "entregas_pct", "base_entregas_pct",
    "promedio_parcial", "base_promedio", "cursos_en_riesgo", "cuotas_vencidas", "cuotas_esperadas",
    "cuotas_fuera_de_costumbre", "deuda_actual", "deuda_ciclo_anterior", "bloquea_matricula", "habito_pago",
    "tramite_pendiente", "primera_generacion", "sin_historial",
    "uplift_microayuda", "uplift_recordatorio", "uplift_mentoria", "uplift_bienvenida",
]


def _clean(v):
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating,)):
        return None if np.isnan(v) else round(float(v), 4)
    return v


# Claves fáciles, a propósito: son cuentas de demostración con datos simulados. El administrador NO está aquí,
# porque puede crear cuentas y ver la auditoría. Con datos reales: KALLPA_CLAVES_DEMO=0.
CLAVES_DEMO = {"alumno1": "alumnodemo2026", "alumno2": "alumnodemo2026", "alumno3": "alumnodemo2026",
               "consejero1": "consejerodemo2026", "docente1": "docentedemo2026"}


def is_demo_account(username: str) -> bool:
    return get_settings().claves_demo and username in CLAVES_DEMO


def restore_demo_passwords() -> int:
    """En cada arranque, las cuentas demo vuelven a su clave conocida y sin bloqueos."""
    if not get_settings().claves_demo:
        return 0
    n = 0
    with db.session() as s:
        for u in s.scalars(select(db.User).where(db.User.username.in_(CLAVES_DEMO))).all():
            u.failed_logins, u.locked_until = 0, None
            if not verify_password(CLAVES_DEMO[u.username], u.password_hash):
                u.password_hash = hash_password(CLAVES_DEMO[u.username])
                u.debe_cambiar_clave, u.clave_temporal_vence = False, None
                s.query(db.AuthSession).filter(db.AuthSession.user_id == u.id).delete()
                n += 1
        if n:
            db.audit(s, "sistema", "claves_demo_restauradas", detalle={"cuentas": n})
        s.commit()
    return n


DEMO_USERS = [("consejero1", "consejero"), ("docente1", "docente"), ("admin1", "admin")]


DATA_VERSION = "2"  # súbelo cuando cambie la forma de calcular riesgos o propuestas: se recargan los datos demo


def seed_database(force: bool = False) -> dict:
    """Carga alumnos y casos. Si la base tiene datos de una versión anterior, los reemplaza
    (conserva usuarios, derivaciones y auditoría). Crea usuarios demo solo si hay contraseña segura."""
    db.ensure_init()
    with db.session() as s:
        n = s.scalar(select(func.count()).select_from(db.Student))
        version = s.get(db.Meta, "data_version")
        if n and not force and version is not None and version.valor == DATA_VERSION:
            return {"estudiantes": n, "sembrado": False}
        if n:  # datos de una versión anterior: se reemplazan las propuestas y los eventos de ejemplo
            s.query(db.Case).delete()
            s.query(db.TutorEvent).filter(db.TutorEvent.proveedor == "simulado").delete()
            s.flush()
        scored = score_active()
        for _, r in scored.iterrows():
            s.merge(db.Student(
                estudiante_id=r["estudiante_id"],
                datos={c: _clean(r[c]) for c in PUBLIC_COLS},
                riesgo=float(r["riesgo"]), alerta=bool(r["alerta"]),
                motivos=list(r["motivos"]), aclaraciones=list(r["aclaraciones"]),
            ))
        s.flush()  # primero los alumnos: los casos apuntan a ellos (Postgres lo exige)
        for _, r in scored.iterrows():
            if r["apoyo_recomendado"] != "ninguno" or r["alerta"]:
                s.add(db.Case(estudiante_id=r["estudiante_id"], apoyo=r["apoyo_recomendado"],
                              con_recordatorio=bool(r["con_recordatorio"]), explicacion=str(r["explicacion"]),
                              beneficio_estimado=float(r["beneficio_estimado"]), costo_soles=float(r["costo_soles"]),
                              checkin="pendiente" if r["alerta"] else "no_aplica"))
        _seed_demo_tutor_events(s)
        _seed_users(s, scored)
        s.merge(db.Meta(clave="data_version", valor=DATA_VERSION))
        db.audit(s, "sistema", "sembrar_datos", detalle={"estudiantes": len(scored), "version": DATA_VERSION})
        s.commit()
        return {"estudiantes": len(scored), "sembrado": True, "gasto_propuesto": scored.attrs.get("gasto_total")}


def _seed_users(s, scored: pd.DataFrame) -> None:
    pwd = get_settings().demo_password
    if len(pwd) < MIN_PASSWORD:
        log.warning("KALLPA_DEMO_PASSWORD no definida o corta: no se crean usuarios demo.")
        return
    # Alumnos demo: uno avanzado con deuda que bloquea, uno que paga a fin de ciclo (sin alerta), un cachimbo.
    picks = {
        "alumno1": scored[(scored["bloquea_matricula"] == 1) & scored["alerta"]],
        "alumno2": scored[(scored["habito_pago"] == "fin_de_ciclo") & (scored["cuotas_vencidas"] > 0)
                          & ~scored["alerta"]],
        "alumno3": scored[(scored["ciclo_actual"] == 1)],
    }
    users = [(u, "alumno", df.iloc[0]["estudiante_id"] if len(df) else None) for u, df in picks.items()]
    users += [(u, role, None) for u, role in DEMO_USERS]
    for username, role, sid in users:
        if s.scalar(select(db.User).where(db.User.username == username)) is None:
            s.add(db.User(username=username, role=role, password_hash=hash_password(
                CLAVES_DEMO[username] if is_demo_account(username) else pwd), estudiante_id=sid))


def secure_admin() -> bool:
    """En producción, admin1 no puede quedarse con la contraseña que comparten las cuentas demo: al entrar se le
    obliga a crear la suya. Se revisa en cada arranque; si ya la cambió, no se toca nada."""
    cfg = get_settings()
    if not cfg.is_prod or len(cfg.demo_password) < MIN_PASSWORD:
        return False
    with db.session() as s:
        u = s.scalar(select(db.User).where(db.User.username == "admin1"))
        if u is None or u.debe_cambiar_clave or not verify_password(cfg.demo_password, u.password_hash):
            return False
        u.debe_cambiar_clave, u.clave_temporal_vence = True, None
        s.query(db.AuthSession).filter(db.AuthSession.user_id == u.id).delete()
        db.audit(s, "sistema", "clave_admin_por_cambiar", "admin1")
        s.commit()
    return True


def _seed_demo_tutor_events(s) -> None:
    """Eventos de ejemplo para que el tablero del docente no esté vacío en la demo (proveedor='simulado')."""
    rng = np.random.default_rng(5)
    temas = ["Bucles (for y while)", "Listas", "Funciones", "Condicionales (if, elif, else)",
             "Errores frecuentes y cómo leerlos", "Cadenas de texto (strings)", "Diccionarios",
             "Variables y tipos de datos"]
    pesos = [0.34, 0.2, 0.12, 0.1, 0.1, 0.06, 0.05, 0.03]
    for _ in range(240):
        s.add(db.TutorEvent(tema=str(rng.choice(temas, p=pesos)), nivel=int(rng.choice([1, 2, 3], p=[.6, .3, .1])),
                            proveedor="simulado", pidio_solucion=bool(rng.random() < 0.22),
                            codigo_quitado=int(rng.random() < 0.05)))
