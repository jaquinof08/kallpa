"""Protocolo de bienestar: textos FIJOS escritos por personas, nunca generados por la IA.

Corrige el fallo de EduAgent, donde un mensaje de crisis podía terminar en el enrutador normal.
Esta revisión va SIEMPRE primero, antes que cualquier otra cosa.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from kallpa.retriever import normalize

_SENALES = json.loads(Path(__file__).with_name("crisis.json").read_text(encoding="utf-8"))
_ORTOGRAFIA = [(re.compile(p), r) for p, r in _SENALES["ortografia"]]
_MODISMOS = [re.compile(p) for p in _SENALES["modismos"]]
_CRISIS = [re.compile(p) for p in _SENALES["crisis"]]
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
# Consentimiento: solo cuenta un «sí» claro. Un «no» en cualquier parte manda; si hay duda, no se avisa a nadie.
_AFIRMA = r"(si+|sip|claro( que si)?|ok|okay|okey|dale|ya|bueno|de acuerdo|esta bien|por favor|porfa|porfavor|acepto|ayudame)"
_YES = re.compile(rf"^{_AFIRMA}([\s,.!;]+({_AFIRMA}|gracias|quiero|lo necesito|me gustaria|que me contacten))*$")
_PIDE = re.compile(r"(ayudame a contactar|\bque (alguien |una persona |un consejero |bienestar )?me (contact|llam|ayud|escrib)"
                   r"|avis(a|ale|en|enle) a (bienestar|mi consejero|un consejero)|\b(quiero|necesito) hablar\b|\bsi (quiero|acepto|por favor)\b)")
_NO = re.compile(r"^(no|nop|nel|nunca|jamas|despues|luego)$"
                 r"|^(no|nop)[\s,.!;]+(gracias|no|por ahora|quiero|deseo|necesito|acepto|hace falta|todavia|estoy bien|es necesario|prefiero|mejor)\b"
                 r"|\b(mejor no|que no|ya no|ahora no|todavia no|aun no|prefiero no|pero no|no quiero|no deseo|no necesito|no hace falta"
                 r"|no me (contact|llam|escrib)\w*|no (le )?avis\w*|no gracias|con nadie|a nadie)\b(?! (puedo|aguanto|doy|se que|me siento|duermo))"
                 r"|\b(mas tarde|en otro momento|otro dia)$")
_SI_CON_TILDE = re.compile(r"^[\s¡!]*s[íÍ]\b", re.I)  # «sí» acepta; «si no pago…» es una condición
_TALK = re.compile(r"\b(quiero|necesito|quisiera|me gustaria|puedo) hablar con (alguien|una persona|un consejero|una consejera"
                   r"|un psicologo|una psicologa|bienestar)\b")

CRISIS_TEXT = (
    "Gracias por contármelo. Lo que sientes importa y no tienes que pasarlo solo.\n\n"
    "Si estás en peligro o piensas hacerte daño, por favor llama ahora a la Línea 113, opción 5 "
    "(salud mental, Minsa; gratuita, 24 horas). En una emergencia, llama al 106 (SAMU).\n\n"
    "Ya avisé a Bienestar Universitario para que una persona te contacte. No sé cuánto tardará, así que si "
    "necesitas hablar ahora, no esperes: llama a la Línea 113. Si estás con alguien de confianza, cuéntale cómo te sientes."
)
MALESTAR_TEXT = (
    "Siento que estés pasando por esto. Es más común de lo que parece y hay personas que pueden "
    "ayudarte. Bienestar Universitario ofrece orientación gratuita y confidencial. Si en algún momento "
    "sientes que no puedes más, llama a la Línea 113, opción 5.\n\n"
    "¿Quieres que le pida a Bienestar que una persona te contacte? Responde «sí» o «no»."
)


def is_crisis(text: str) -> bool:
    t = re.sub(r"\s+", " ", normalize(text))
    for p, r in _ORTOGRAFIA:
        t = p.sub(r, t)
    for p in _MODISMOS:  # «cortarme el pelo», «morir de risa»: se borra solo esa frase
        t = p.sub(" ", t)
    return any(p.search(t) for p in _CRISIS)


def check(text: str) -> str | None:
    """Devuelve 'crisis', 'malestar' o None."""
    if is_crisis(text):
        return "crisis"
    t = normalize(text)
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


def _plano(text: str) -> str:
    return re.sub(r"\s+", " ", normalize(text)).strip(" ¡!¿?.,;")


def is_no(text: str) -> bool:
    return bool(_NO.search(_plano(text)))


def is_yes(text: str) -> bool:
    if is_no(text):
        return False
    t = _plano(text)
    return bool(_YES.search(t) or _PIDE.search(t) or _SI_CON_TILDE.match(text))


def wants_to_talk(text: str) -> bool:
    t = _plano(text)
    return any(not t[:m.start()].endswith("no ") for m in _TALK.finditer(t))


def talk() -> dict:
    """El alumno pidió por su cuenta hablar con una persona."""
    return {"respuesta": "Claro. Ya avisé a Bienestar Universitario para que una persona te contacte esta semana. "
                         "Si es urgente, llama gratis a la Línea 113, opción 5.",
            "agente": "bienestar", "proveedor": "texto_fijo", "fuentes": [],
            "crear_derivacion": {"nivel": "solicitada", "motivo": "El alumno pidió hablar con alguien"}}


OFERTA_MALESTAR = {"nivel": "solicitada", "motivo": "Expresó malestar emocional en el chat"}


def answer_offer(text: str, session) -> dict | None:
    """Respuesta a una derivación ofrecida antes (en el asistente o en el tutor). Solo con un «sí» se avisa."""
    offer, session.oferta_pendiente = session.oferta_pendiente, None  # si cambió de tema, la oferta se descarta
    if offer is None:
        return None
    out = {"agente": "bienestar", "proveedor": "texto_fijo", "fuentes": []}
    if is_yes(text):
        quien = "a tu consejero" if offer.get("nivel") == "retencion" else "a Bienestar Universitario"
        return out | {"crear_derivacion": offer,
                      "respuesta": f"Listo, ya avisé {quien}. Una persona te contactará esta semana por los medios que "
                                   "tiene registrados la universidad. Mientras tanto, aquí sigo para lo que necesites."}
    if is_no(text):
        return out | {"respuesta": "Está bien, no aviso a nadie. Si cambias de opinión, escribe «quiero hablar con "
                                   "alguien»."}
    return None
