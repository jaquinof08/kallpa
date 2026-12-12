"""Tutores por curso: cada curso responde con el material que sube su docente (RAG por curso)."""
from __future__ import annotations

import re
import threading

from sqlalchemy import func, select

from kallpa import db
from kallpa.retriever import Retriever, parse_markdown
from kallpa.tutor.tutor import GUIDE_DIR, Tutor

DEFAULT_COURSE = {"id": "PROG1", "nombre": "Programación en Python", "docente": "docente1"}
MAX_MATERIAL = 200_000   # caracteres por archivo
MIN_MATERIAL = 50
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

_cache: dict[str, tuple[tuple, Tutor]] = {}
_lock = threading.Lock()


def ensure_default_course() -> None:
    db.ensure_init()
    with db.session() as s:
        if s.get(db.Course, DEFAULT_COURSE["id"]) is None:
            s.add(db.Course(**DEFAULT_COURSE))
            s.commit()


def clean_material(titulo: str, contenido: str) -> tuple[str, str]:
    titulo = _CONTROL.sub("", (titulo or "")).strip()[:120]
    contenido = _CONTROL.sub("", (contenido or "")).replace("\r\n", "\n").strip()
    if len(titulo) < 3:
        raise ValueError("Ponle un título de al menos 3 caracteres.")
    if len(contenido) < MIN_MATERIAL:
        raise ValueError("El material está vacío o es muy corto.")
    if len(contenido) > MAX_MATERIAL:
        raise ValueError("El archivo es muy grande (máximo 200 000 caracteres).")
    return titulo, contenido


def _version(s, curso_id: str) -> tuple:
    return tuple(s.execute(select(func.count(), func.max(db.Material.id))
                           .where(db.Material.curso_id == curso_id, db.Material.activo.is_(True))).one())


def get_tutor(curso_id: str) -> Tutor | None:
    """Tutor del curso con su material vigente (se reconstruye solo cuando el material cambia)."""
    with db.session() as s:
        course = s.get(db.Course, curso_id)
        if course is None:
            return None
        version = _version(s, curso_id)
        with _lock:
            cached = _cache.get(curso_id)
            if cached and cached[0] == version:
                return cached[1]
        rows = s.scalars(select(db.Material).where(db.Material.curso_id == curso_id,
                                                   db.Material.activo.is_(True))).all()
        chunks = []
        for m in rows:
            chunks += parse_markdown(m.contenido, m.titulo, f"material-{m.id}")
    folder = GUIDE_DIR if curso_id == DEFAULT_COURSE["id"] else None  # guía base del curso de ejemplo
    if not chunks and folder is None:
        return None
    tutor = Tutor(Retriever(folder=folder, chunks=chunks), syllabus=None if folder else {})
    with _lock:
        _cache[curso_id] = (version, tutor)
    return tutor
