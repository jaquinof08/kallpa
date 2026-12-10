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
    r"ya no puedo mas", r"no puedo con todo", r"todo me supera", r"ansiedad", r"no duermo", r"ataque de panico",
    r"quiero dejar todo",
    r"(estoy|me siento|ando|sigo) (muy |tan |super |bien |demasiado |algo )?"
    r"(deprimid|ansios|estresad|agotad|desesperad|agobiad|abrumad|saturad|colapsad|quemad|triste|sol[oa]\b|mal\b|vaci[oa])",
]
# Pensar en dejar la carrera NO es una crisis de salud mental: es justo lo que KALLPA busca prevenir.
_RETENCION = [
    r"dejar (la universidad|la u\b|la carrera|de estudiar|los estudios)", r"retirarme de la (universidad|carrera|u\b)",
    r"abandonar (la carrera|la universidad|los estudios|la u\b)", r"ya no (voy a|quiero|puedo) (seguir )?estudiar",
    r"no puedo (pagar|con los pagos|seguir pagando)", r"no me alcanza (para|el dinero|la plata)",
    r"pienso en (retirarme|dejar)", r"me voy a retirar", r"salirme de la (universidad|carrera)",
]
_CAUSAS = {
    "pagos": r"pag|dinero|plata|deud|cuota|alcanza|econom|pension|trabajo para pagar",
    "notas": r"nota|jal|desaprob|curso|no entiendo|me va mal|repet|examen",
    "tiempo": r"trabaj|tiempo|horario|famil|hij|cuidar|turno",
}
_YES = re.compile(r"^(si|claro|ok|okay|dale|por favor|bueno|ya|de acuerdo|esta bien|porfa|sip|ayudame)\b|"
                  r"(ayudame a contactar|que me contacten|quiero hablar|avisa(le)? a bienestar|si por favor)")
_NO = re.compile(r"^(no|ahora no|despues|mejor no|todavia no|nop)\b")
_TALK = re.compile(r"quiero hablar con (alguien|una persona|un consejero|un psicologo|bienestar)|"
                   r"necesito hablar con (alguien|una persona)")

CRISIS_TEXT = (
    "Gracias por contármelo. Lo que sientes importa y no tienes que pasarlo solo.\n\n"
    "Si estás en peligro o piensas hacerte daño, por favor llama ahora a la Línea 113, opción 5 "
    "(salud mental, Minsa; gratuita, 24 horas). En una emergencia, llama al 106 (SAMU).\n\n"
    "Ya avisé a Bienestar Universitario para que una persona te contacte hoy. "
    "Si estás con alguien de confianza, cuéntale cómo te sientes."
)
MALESTAR_TEXT = (
    "Siento que estés pasando por esto. Es más común de lo que parece y hay personas que pueden "
    "ayudarte. Bienestar Universitario ofrece orientación gratuita y confidencial. Si en algún momento "
    "sientes que no puedes más, llama a la Línea 113, opción 5.\n\n"
    "¿Quieres que le pida a Bienestar que una persona te contacte? Responde «sí» o «no»."
)


def check(text: str) -> str | None:
    """Devuelve 'crisis', 'malestar' o None."""
    t = normalize(text)
    if any(re.search(p, t) for p in _CRISIS):
        return "crisis"
    for p in _MALESTAR:  # "no me siento mal" no es malestar (las crisis se atienden siempre, arriba)
        if any(not t[max(0, m.start() - 3):m.start()].endswith("no ") for m in re.finditer(p, t)):
            return "malestar"
    return None


def respond(level: str) -> dict:
    out = {
        "respuesta": CRISIS_TEXT if level == "crisis" else MALESTAR_TEXT,
        "agente": "bienestar", "nivel_bienestar": level,
        "derivacion_humana": level == "crisis", "fuentes": ["[Bienestar y salud emocional · Si te sientes muy mal]"],
        "proveedor": "texto_fijo",
    }
    if level == "crisis":  # por seguridad, en crisis se avisa siempre (y el texto lo dice)
        out["crear_derivacion"] = {"nivel": "crisis", "motivo": "Mensaje con señales de crisis en el chat"}
    return out


def check_retention(text: str) -> str | None:
    """Si el alumno dice que piensa dejar la carrera, devuelve la causa probable: pagos, notas, tiempo o general."""
    t = normalize(text)
    if not any(re.search(p, t) for p in _RETENCION):
        return None
    for cause, pattern in _CAUSAS.items():
        if re.search(pattern, t):
            return cause
    return "general"


RETENCION_OPCIONES = {
    "pagos": ["Fraccionamiento: dividir tu deuda en cuotas más pequeñas (se pide en Bienestar o Tesorería).",
              "Microayuda: si vas bien en tus cursos y una deuda pequeña te bloquea, puede cubrirse.",
              "Becas: hay becas por situación económica y la Beca Permanencia de Pronabec."],
    "notas": ["Tutoría y mentoría gratuitas: alguien te acompaña con metas semanales.",
              "Retiro de un curso (hasta la semana 10): no cuenta como desaprobado y alivia tu carga.",
              "Para Programación, el tutor de este chat te guía paso a paso."],
    "tiempo": ["Retiro de un curso (hasta la semana 10) para bajar tu carga este ciclo.",
               "Reserva de matrícula: si necesitas parar un ciclo, no pierdes tu vacante.",
               "Mentoría para organizar tu tiempo entre trabajo, familia y estudios."],
    "general": ["Hablar con un consejero para ver juntos qué está pasando.",
                "Reserva de matrícula: si necesitas parar, es mejor reservar que dejar de venir.",
                "Fraccionamiento, mentoría o retiro de un curso, según lo que más te pese."],
}


def retention(cause: str) -> dict:
    opciones = "\n".join(f"• {o}" for o in RETENCION_OPCIONES[cause])
    return {
        "respuesta": ("Gracias por contármelo. Antes de tomar esa decisión, mira estas opciones que tienen otros "
                      f"alumnos en tu situación:\n{opciones}\n\n¿Quieres que un consejero te contacte esta semana "
                      "para verlo juntos? Responde «sí» o «no»."),
        "agente": "retencion", "causa": cause, "proveedor": "texto_fijo",
        "fuentes": ["[Pagos, cuotas y fraccionamiento · Fraccionamiento]", "[Matrícula y pre-matrícula · Reserva de matrícula]"],
    }


def is_yes(text: str) -> bool:
    return bool(_YES.search(normalize(text).strip(" ¡!¿?.,")))


def is_no(text: str) -> bool:
    return bool(_NO.search(normalize(text).strip(" ¡!¿?.,")))


def wants_to_talk(text: str) -> bool:
    return bool(_TALK.search(normalize(text)))
