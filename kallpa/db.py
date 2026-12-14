"""Base de datos: SQLite en tu PC, Postgres (Neon) en la nube. Mismo código con SQLAlchemy.

Privacidad: solo IDs seudónimos. No se guardan nombres, DNI ni el texto de las conversaciones.
Del tutor solo se guardan eventos agregables (tema, nivel, proveedor) para el tablero del docente.
"""
from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    event,
    inspect,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from kallpa.config import get_settings


def now() -> datetime:
    return datetime.now(UTC)


def as_utc(dt: datetime) -> datetime:
    """SQLite devuelve fechas sin zona; Postgres las devuelve en la zona del servidor. Todo a UTC."""
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "usuarios"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    role: Mapped[str] = mapped_column(String(20))  # alumno | consejero | docente | admin
    password_hash: Mapped[str] = mapped_column(String(300))
    estudiante_id: Mapped[str | None] = mapped_column(String(20), nullable=True)
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Cuenta creada por el admin: entra con una clave temporal y debe crear la suya antes de usar KALLPA.
    debe_cambiar_clave: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    clave_temporal_vence: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AuthSession(Base):
    __tablename__ = "sesiones"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)  # nunca el token en claro
    user_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Student(Base):
    __tablename__ = "estudiantes"
    estudiante_id: Mapped[str] = mapped_column(String(20), primary_key=True)
    datos: Mapped[dict] = mapped_column(JSON)          # foto de la semana 8 y línea base
    riesgo: Mapped[float] = mapped_column(Float, index=True)
    alerta: Mapped[bool] = mapped_column(Boolean, index=True)
    motivos: Mapped[list] = mapped_column(JSON)
    aclaraciones: Mapped[list] = mapped_column(JSON)


class Case(Base):
    """Propuesta de apoyo. Nada se ejecuta sin la aprobación de una persona."""
    __tablename__ = "casos"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[str] = mapped_column(ForeignKey("estudiantes.estudiante_id"), index=True)
    apoyo: Mapped[str] = mapped_column(String(20))
    con_recordatorio: Mapped[bool] = mapped_column(Boolean, default=False)
    beneficio_estimado: Mapped[float] = mapped_column(Float)
    costo_soles: Mapped[float] = mapped_column(Float)
    estado: Mapped[str] = mapped_column(String(20), default="propuesto", index=True)
    checkin: Mapped[str] = mapped_column(String(20), default="pendiente")  # respuesta del alumno
    decidido_por: Mapped[str | None] = mapped_column(String(40), nullable=True)
    nota: Mapped[str | None] = mapped_column(Text, nullable=True)
    explicacion: Mapped[str | None] = mapped_column(String(300), nullable=True)  # por qué ese apoyo (o ninguno)
    actualizado: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class WellbeingReferral(Base):
    """Pedido para que una persona contacte al alumno. Solo se crea si el alumno acepta, salvo en crisis."""
    __tablename__ = "derivaciones_bienestar"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[str | None] = mapped_column(String(20), nullable=True)
    nivel: Mapped[str] = mapped_column(String(20))  # crisis | solicitada | ayuda | apoyo | retencion
    motivo: Mapped[str | None] = mapped_column(String(120), nullable=True)
    estado: Mapped[str] = mapped_column(String(20), default="abierta")
    atendido_por: Mapped[str | None] = mapped_column(String(40), nullable=True)
    creado: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Meta(Base):
    """Datos internos (por ejemplo, la versión de los datos demo cargados)."""
    __tablename__ = "meta"
    clave: Mapped[str] = mapped_column(String(40), primary_key=True)
    valor: Mapped[str] = mapped_column(String(200))


class Course(Base):
    """Curso con su propio tutor: responde solo con el material que sube su docente."""
    __tablename__ = "cursos"
    id: Mapped[str] = mapped_column(String(20), primary_key=True)  # p. ej. PROG1
    nombre: Mapped[str] = mapped_column(String(120))
    docente: Mapped[str] = mapped_column(String(40))  # usuario docente responsable


class Material(Base):
    __tablename__ = "materiales"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    curso_id: Mapped[str] = mapped_column(ForeignKey("cursos.id"), index=True)
    titulo: Mapped[str] = mapped_column(String(120))
    contenido: Mapped[str] = mapped_column(Text)
    subido_por: Mapped[str] = mapped_column(String(40))
    activo: Mapped[bool] = mapped_column(Boolean, default=True)
    creado: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Defense(Base):
    """"Defiende tu código": preguntas sobre el código propio. Informa al docente; no es una nota."""
    __tablename__ = "defensas"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[str | None] = mapped_column(String(20), index=True, nullable=True)
    curso_id: Mapped[str] = mapped_column(ForeignKey("cursos.id"), index=True)
    ejercicio: Mapped[str] = mapped_column(String(120))
    codigo: Mapped[str] = mapped_column(Text)
    preguntas: Mapped[list] = mapped_column(JSON)
    respuestas: Mapped[list | None] = mapped_column(JSON, nullable=True)
    evaluacion: Mapped[list | None] = mapped_column(JSON, nullable=True)
    nivel_global: Mapped[str | None] = mapped_column(String(10), nullable=True)  # alta | media | baja
    proveedor: Mapped[str] = mapped_column(String(20), default="offline")
    creado: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class TutorEvent(Base):
    __tablename__ = "eventos_tutor"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    curso_id: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    tema: Mapped[str] = mapped_column(String(80), index=True)
    nivel: Mapped[int] = mapped_column(Integer)
    proveedor: Mapped[str] = mapped_column(String(20))
    codigo_quitado: Mapped[int] = mapped_column(Integer, default=0)
    pidio_solucion: Mapped[bool] = mapped_column(Boolean, default=False)
    creado: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AuditLog(Base):
    __tablename__ = "auditoria"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    actor: Mapped[str] = mapped_column(String(40))
    accion: Mapped[str] = mapped_column(String(60))
    objetivo: Mapped[str | None] = mapped_column(String(80), nullable=True)
    detalle: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    creado: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


_engine = None
_Session: sessionmaker | None = None


def _normalize_url(url: str) -> str:
    # Neon entrega "postgresql://..."; SQLAlchemy necesita el driver psycopg 3.
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def init(url: str | None = None):
    global _engine, _Session
    url = _normalize_url(url or get_settings().database_url)
    kwargs = {"pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    _engine = create_engine(url, **kwargs)
    if url.startswith("sqlite"):
        # SQLite no revisa las llaves foráneas por defecto; Postgres (Neon) sí. Así ambos se comportan igual.
        @event.listens_for(_engine, "connect")
        def _fk_on(dbapi_conn, _record):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()
    Base.metadata.create_all(_engine)
    _add_missing_columns(_engine)
    _Session = sessionmaker(_engine, expire_on_commit=False)
    return _engine


def _add_missing_columns(engine) -> None:
    """Migración mínima: si una tabla ya existía (por ejemplo en Neon) y le faltan columnas nuevas,
    las agrega como opcionales. Nunca borra ni modifica columnas existentes."""
    insp = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            existing = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name in existing:
                    continue
                coltype = col.type.compile(dialect=engine.dialect)
                # Nombres fijos definidos en este archivo (no vienen del usuario).
                conn.exec_driver_sql(f'ALTER TABLE {table.name} ADD COLUMN {col.name} {coltype}')  # nosec B608


def get_meta(key: str) -> str | None:
    with session() as s:
        row = s.get(Meta, key)
        return row.valor if row else None


def ensure_init():
    """Conecta solo si aún no hay conexión (no reemplaza la que ya abrió la aplicación)."""
    return _engine if _engine is not None else init()


def session() -> Session:
    if _Session is None:
        init()
    return _Session()


def audit(db: Session, actor: str, accion: str, objetivo: str | None = None, detalle: dict | None = None):
    db.add(AuditLog(actor=actor, accion=accion, objetivo=objetivo, detalle=detalle))

