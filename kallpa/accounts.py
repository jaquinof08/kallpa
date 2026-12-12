"""Cuentas creadas por el administrador: clave temporal y ficha de alumno nuevo.

Privacidad: KALLPA no guarda nombres reales. La cuenta solo tiene un usuario (p. ej. «saquino») y, si es
alumno, un código UA-NNNNN. El nombre de la persona queda donde ya está: en el registro de la universidad.
"""
from __future__ import annotations

import re
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from kallpa import db
from kallpa.data.synth import CARRERAS
from kallpa.web.security import hash_password

TEMP_HOURS = 72
USERNAME = re.compile(r"^[a-z][a-z0-9_.-]{2,39}$")
ROLES = ("alumno", "consejero", "docente", "admin")
_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # sin 0/O ni 1/l/I: se dicta sin errores


def temp_password() -> str:
    """Clave temporal fácil de dictar: Kallpa-xxxx-xxxx-xxxx (≈ 70 bits de azar)."""
    groups = ["".join(secrets.choice(_ALPHABET) for _ in range(4)) for _ in range(3)]
    return "Kallpa-" + "-".join(groups)


def new_student_record(estudiante_id: str, carrera: str) -> dict:
    """Ficha de un alumno de primer ciclo, sin historial: su línea base se irá formando con sus propias semanas."""
    return {
        "estudiante_id": estudiante_id, "carrera": carrera, "turno": "mañana", "ciclo_actual": 1,
        "creditos_aprobados": 0, "creditos_carrera": 200, "avance_pct": 0.0,
        "asistencia": 100.0, "base_asistencia": 100.0, "lms_semanal": 0.0, "base_lms_semanal": 0.0,
        "entregas_pct": 100.0, "base_entregas_pct": 100.0, "promedio_parcial": 0.0, "base_promedio": 0.0,
        "cursos_en_riesgo": 0, "cuotas_vencidas": 0, "cuotas_esperadas": 0, "cuotas_fuera_de_costumbre": 0,
        "deuda_actual": 0.0, "deuda_ciclo_anterior": 0.0, "bloquea_matricula": 0, "habito_pago": "sin_historial",
        "tramite_pendiente": 0, "primera_generacion": 0, "sin_historial": 1,
        "uplift_microayuda": 0.0, "uplift_recordatorio": 0.0, "uplift_mentoria": 0.0, "uplift_bienvenida": 0.0,
    }


def _next_student_id(s) -> str:
    ids = s.scalars(select(db.Student.estudiante_id).where(db.Student.estudiante_id.like("UA-%"))).all()
    # Las cuentas reales usan su propio rango (UA-50001…) para no chocar nunca con los alumnos simulados.
    nums = [int(i[3:]) for i in ids if i[3:].isdigit() and int(i[3:]) > 50000]
    return f"UA-{max(nums, default=50000) + 1}"


def create_account(s, actor: str, username: str, role: str, carrera: str | None = None) -> tuple[db.User, str]:
    """Crea la cuenta con clave temporal y la devuelve UNA sola vez (solo se guarda su huella scrypt)."""
    username = username.strip().lower()
    if not USERNAME.match(username):
        raise ValueError("Usuario: solo minúsculas, números, punto o guion; entre 3 y 40 caracteres.")
    if role not in ROLES:
        raise ValueError("Rol no válido.")
    if s.scalar(select(db.User).where(db.User.username == username)):
        raise LookupError("Ese usuario ya existe.")
    estudiante_id = None
    if role == "alumno":
        if carrera not in CARRERAS:
            raise ValueError("Elige una carrera de la lista.")
        estudiante_id = _next_student_id(s)
        s.add(db.Student(estudiante_id=estudiante_id, datos=new_student_record(estudiante_id, carrera), riesgo=0.0,
                         alerta=False, motivos=[], aclaraciones=[]))
    clave = temp_password()
    u = db.User(username=username, role=role, password_hash=hash_password(clave), estudiante_id=estudiante_id,
                debe_cambiar_clave=True, clave_temporal_vence=datetime.now(UTC) + timedelta(hours=TEMP_HOURS))
    s.add(u)
    db.audit(s, actor, "crear_usuario", username, {"rol": role, "estudiante_id": estudiante_id})
    return u, clave


def reset_password(s, actor: str, username: str) -> str:
    u = s.scalar(select(db.User).where(db.User.username == username))
    if u is None:
        raise LookupError("No existe ese usuario.")
    clave = temp_password()
    u.password_hash = hash_password(clave)
    u.debe_cambiar_clave, u.clave_temporal_vence = True, datetime.now(UTC) + timedelta(hours=TEMP_HOURS)
    u.failed_logins, u.locked_until = 0, None
    s.query(db.AuthSession).filter(db.AuthSession.user_id == u.id).delete()   # cierra sus sesiones abiertas
    db.audit(s, actor, "restablecer_clave", username)
    return clave
