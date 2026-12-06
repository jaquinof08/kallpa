"""Protocolo de bienestar: textos FIJOS escritos por personas, nunca generados por la IA.

Corrige el fallo de EduAgent, donde un mensaje de crisis podía terminar en el enrutador normal.
Esta revisión va SIEMPRE primero, antes que cualquier otra cosa.
"""
from __future__ import annotations

import re

from kallpa.retriever import normalize

_CRISIS = [
    r"suicid", r"quitarme la vida", r"matarme", r"no quiero (seguir )?vivir", r"hacerme dan[oi]",
    r"autolesi", r"cortarme", r"acabar con (todo|mi vida)", r"desaparecer para siempre",
    r"mejor si no existiera", r"no vale la pena vivir", r"me quiero morir", r"quiero morir",
]
_MALESTAR = [
    r"ya no puedo mas", r"estoy (muy )?(deprimid|ansios|estresad|agotad|desesperad)", r"ansiedad",
    r"me siento (muy )?(sol[oa]|mal|vaci[oa]|triste)", r"no duermo", r"ataque de panico",
    r"quiero dejar (la universidad|todo)", r"pienso en (retirarme|dejar la u)",
]

CRISIS_TEXT = (
    "Gracias por contármelo. Lo que sientes importa y no tienes que pasarlo solo.\n\n"
    "Si estás en peligro o piensas hacerte daño, por favor llama ahora a la Línea 113, opción 5 "
    "(salud mental, Minsa; gratuita, 24 horas). En una emergencia, llama al 106 (SAMU).\n\n"
    "También puedo avisar a Bienestar Universitario para que una persona te contacte hoy. "
    "Si estás con alguien de confianza, cuéntale cómo te sientes."
)
MALESTAR_TEXT = (
    "Siento que estés pasando por esto. Es más común de lo que parece y hay personas que pueden "
    "ayudarte. Bienestar Universitario ofrece orientación gratuita y confidencial; puedo ayudarte a "
    "pedir una cita. Si en algún momento sientes que no puedes más, llama a la Línea 113, opción 5. "
    "¿Quieres que sigamos con lo que estabas haciendo o prefieres que te ayude a contactar a Bienestar?"
)


def check(text: str) -> str | None:
    """Devuelve 'crisis', 'malestar' o None."""
    t = normalize(text)
    if any(re.search(p, t) for p in _CRISIS):
        return "crisis"
    if any(re.search(p, t) for p in _MALESTAR):
        return "malestar"
    return None


def respond(level: str) -> dict:
    return {
        "respuesta": CRISIS_TEXT if level == "crisis" else MALESTAR_TEXT,
        "agente": "bienestar", "nivel_bienestar": level,
        "derivacion_humana": level == "crisis", "fuentes": ["[Bienestar y salud emocional · Si te sientes muy mal]"],
        "proveedor": "texto_fijo",
    }
