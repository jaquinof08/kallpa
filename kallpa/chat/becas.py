"""Becas a las que el alumno podría postular, según su perfil.

Las becas del Estado (Pronabec) se verificaron en fuentes oficiales y de prensa el 12/12/2026; las convocatorias
cambian cada año, así que cada respuesta pide confirmar en la página oficial. Las becas internas son de la
demo y van marcadas como ejemplo: no son las becas oficiales de la Universidad Autónoma.
"""
from __future__ import annotations

import re

VERIFICADO = "12/12/2026"
UNIVERSIDAD = {"nombre": "Universidad Autónoma del Perú", "gestion": "privada"}

CATALOGO = [
    {"id": "excelencia", "nombre": "Beca de Excelencia Académica", "origen": "interna",
     "cubre": "50 % de la pensión del ciclo siguiente.",
     "requisitos": ["Promedio ponderado de 15 o más", "Ningún curso desaprobado en el ciclo"],
     "como": "Se postula en Bienestar al cierre de cada ciclo.", "url": None},
    {"id": "socioeconomica", "nombre": "Beca Socioeconómica", "origen": "interna",
     "cubre": "Rebaja de la pensión según la evaluación social.",
     "requisitos": ["Ficha socioeconómica evaluada por Bienestar", "Matrícula vigente", "Promedio de 11 o más"],
     "como": "Pide la evaluación en Bienestar; responde en unas dos semanas.", "url": None},
    {"id": "fraccionamiento", "nombre": "Microayuda o fraccionamiento de deuda", "origen": "interna",
     "cubre": "Dividir la deuda en cuotas o un apoyo puntual para no perder la matrícula.",
     "requisitos": ["Tener cuotas vencidas o una deuda que bloquee la matrícula"],
     "como": "Se pide en Bienestar o con tu consejero.", "url": None},
    {"id": "permanencia", "nombre": "Beca Permanencia (Pronabec)", "origen": "pronabec",
     "cubre": "Alimentación, movilidad local y útiles hasta terminar la carrera.",
     "requisitos": ["Estudiar en una universidad pública", "Buen rendimiento académico",
                    "Clasificación socioeconómica (SISFOH) según las bases"],
     "como": "Convocatoria anual de Pronabec; la de 2025 ofreció 8000 becas.",
     "url": "https://www.gob.pe/institucion/pronabec/colecciones/6339-noticias-sobre-beca-permanencia"},
    {"id": "credito", "nombre": "Crédito Educativo (Pronabec)", "origen": "pronabec",
     "cubre": "Un préstamo para estudios con condiciones del Estado.",
     "requisitos": ["Revisar las condiciones vigentes en Pronabec"],
     "como": "Se solicita en la página de créditos de Pronabec.",
     "url": "https://www.pronabec.gob.pe/"},
    {"id": "beca18", "nombre": "Beca 18 (Pronabec)", "origen": "pronabec",
     "cubre": "Beca integral para empezar una carrera.",
     "requisitos": ["Haber terminado el colegio con alto rendimiento", "Ingresar a una institución elegible para iniciar estudios"],
     "como": "La convocatoria 2027 cerró la inscripción el 18 de octubre de 2026.",
     "url": "https://www.pronabec.gob.pe/beca-18/"},
    {"id": "becaperu", "nombre": "Beca Perú (Pronabec)", "origen": "pronabec",
     "cubre": "Estudios en universidades e institutos privados que donan las vacantes.",
     "requisitos": ["Haber egresado del colegio", "Iniciar estudios en una institución participante"],
     "como": "Tuvo dos momentos de postulación en 2026; el segundo cerró el 8 de julio.",
     "url": "https://www.gob.pe/institucion/pronabec/noticias/1415682-este-miercoles-8-de-julio-cierra-postulacion-a-beca-peru-2026-para-estudiar-una-carrera"},
    {"id": "bicentenario", "nombre": "Beca Generación del Bicentenario (Pronabec)", "origen": "pronabec",
     "cubre": "Maestría o doctorado en el extranjero.",
     "requisitos": ["Haber egresado", "Tercio superior al cierre del pregrado"],
     "como": "Es de posgrado: sirve cuando termines la carrera.",
     "url": "https://www.gob.pe/institucion/pronabec/noticias/1468461-conoce-los-requisitos-para-obtener-una-beca-de-posgrado-en-el-extranjero"},
]
_BY_ID = {b["id"]: b for b in CATALOGO}

_ASKS = re.compile(r"\bbecas?\b|pronabec|cr[eé]dito educativo|financiar (?:mis |la )?(?:estudios|carrera)|"
                   r"pagar (?:mis estudios|la carrera)|ayuda econ[oó]mica para estudiar", re.I)


def asks(text: str) -> bool:
    return bool(_ASKS.search(text or ""))


def _num(student, key, default=0.0) -> float:
    try:
        return float(student.get(key, default) or 0)
    except (TypeError, ValueError):
        return default


def match(student) -> dict:
    """Clasifica cada beca en: puedes postular, más adelante o no aplica, con la razón en palabras."""
    prom = _num(student, "promedio_parcial")
    sin_notas = prom <= 0
    deuda = _num(student, "deuda_actual") > 0 or _num(student, "cuotas_vencidas") > 0 or _num(student, "bloquea_matricula") > 0
    out = {"puedes": [], "despues": [], "no_aplica": []}

    def put(where, bid, razon):
        out[where].append({**_BY_ID[bid], "razon": razon})

    if sin_notas:
        put("despues", "excelencia", "Aún no tienes notas este ciclo: podrás postular al cerrarlo si llegas a 15.")
    elif prom >= 15:
        put("puedes", "excelencia", f"Tu promedio parcial es {prom:.1f}.")
    else:
        put("despues", "excelencia", f"Tu promedio parcial es {prom:.1f}; te faltan {15 - prom:.1f} puntos para 15.")
    if sin_notas or prom >= 11:
        put("puedes", "socioeconomica", "Cumples el promedio mínimo; falta la evaluación de Bienestar."
            + (" Te conviene: tienes pagos pendientes." if deuda else ""))
    else:
        put("despues", "socioeconomica", f"Necesitas promedio de 11 o más (hoy {prom:.1f}).")
    if deuda:
        put("puedes", "fraccionamiento", "Tienes cuotas vencidas o una deuda: pídelo antes de la matrícula.")
    put("puedes", "credito", "Es una opción si la pensión se te hace difícil; revisa sus condiciones.")
    put("despues", "bicentenario", "Para cuando egreses, si terminas en el tercio superior.")
    put("no_aplica", "permanencia", f"Es solo para universidades públicas y la {UNIVERSIDAD['nombre']} es privada.")
    put("no_aplica", "beca18", "Es para quienes empiezan estudios; tú ya estudias.")
    put("no_aplica", "becaperu", "Es para iniciar una carrera; tú ya estudias.")
    return out


def suggestions_for_case(motivos: list[str], student=None) -> list[str]:
    """Para el consejero: si un motivo es económico, las becas que el alumno SÍ cumple hoy (mismo filtro que él ve)."""
    text = " ".join(motivos or []).lower()
    if not re.search(r"cuota|deuda|pago|bloque", text):
        return []
    if student is None:
        return [_BY_ID["fraccionamiento"]["nombre"], _BY_ID["credito"]["nombre"]]
    return [b["nombre"] for b in match(student)["puedes"] if b["id"] != "excelencia"]


def answer(student) -> dict:
    if student is None:
        return {"respuesta": "No encuentro tus datos de alumno para ver qué becas te calzan.", "fuentes": [],
                "proveedor": "datos"}
    m = match(student)
    tag = lambda b: " (ejemplo)" if b["origen"] == "interna" else ""  # noqa: E731
    lines = ["Según tu perfil, estas son tus opciones:", "", "**Puedes postular**"]
    lines += [f"• **{b['nombre']}**{tag(b)}: {b['cubre']} {b['razon']}" for b in m["puedes"]]
    if m["despues"]:
        lines += ["", "**Más adelante**"] + [f"• **{b['nombre']}**{tag(b)}: {b['razon']}" for b in m["despues"]]
    lines += ["", "**No aplican a tu caso**"] + [f"• {b['nombre']}: {b['razon']}" for b in m["no_aplica"]]
    lines += ["", f"Las becas de Pronabec se revisaron el {VERIFICADO}: confirma fechas y requisitos en la página "
              "oficial antes de postular. Las becas internas son de ejemplo: no son las oficiales de la universidad."]
    return {"respuesta": "\n".join(lines), "proveedor": "datos", "agente": "becas", "becas": m,
            "fuentes": ["Pronabec · gob.pe", "Becas internas · ejemplo"]}
