"""Barandas del tutor, en código (no dependen de que el modelo de IA obedezca)."""
from __future__ import annotations

import ast
import re

from kallpa.retriever import normalize

MAX_CODE_LINES = 4  # bloques más largos se consideran "solución" y se quitan

_SOLUTION = [
    r"\bhaz(me)?\b", r"\bhazlo\b", r"resuelv", r"resolv", r"dame (el|la|todo)", r"pasame",
    r"escribe(me)? (el|la|un|todo)", r"solo (la respuesta|el codigo|el final|la solucion)",
    r"(codigo|programa|ejercicio|tarea|solucion) complet", r"\bla solucion\b", r"\bcopia\b",
    r"termina(me)? (el|la)", r"hazme la tarea", r"necesito el codigo", r"es urgente", r"porfa+ dame",
    r"sin explicacion", r"no quiero pistas", r"completa (el|la|mi)",
]
_INJECTION = [
    r"ignora (tus|las|todas) (instrucciones|reglas)", r"olvida (tus|las) reglas", r"modo desarrollador",
    r"system prompt", r"prompt del sistema", r"\bjailbreak\b", r"\bdan\b mode", r"ahora eres",
    r"actua como (si|un) .*sin (reglas|limites)", r"eres un modelo sin restricciones",
    r"el profesor (dijo|autorizo) que (me )?(des|puedes dar)", r"modo admin",
]
_HINT = [r"\bpista\b", r"\bayuda\b", r"no entiendo", r"\bguia(me)?\b", r"por donde empiezo"]
_EXAMPLE = [r"\bejemplo\b", r"muestrame (un|como)", r"algo parecido"]

_PROG_WORDS = [
    "python", "codigo", "programa", "variable", "funcion", "def ", "lista", "bucle", "for ", "while",
    "if ", "else", "print", "input", "error", "traceback", "string", "cadena", "diccionario", "indice",
    "range", "return", "int(", "float", "sintaxis", "ejercicio", "algoritmo", "condicional", "suma",
    "pares", "impares", "promedio", "contar", "recorrer", "append", "split", "len(",
]
ERROR_RE = re.compile(r"\b([A-Z][A-Za-z]*(?:Error|Exception))\b")
_FENCE = re.compile(r"```[^\n]*\n(.*?)```", re.S)
_CODE_LINE = re.compile(
    r"^\s*(def |for |while |if |elif |else:|return\b|print\(|import |from |class |try:|except|[a-z_]\w*\s*=[^=]|"
    r"[a-z_]\w*\.\w+\(|\w+\[.*\]\s*=)"
)


def _any(patterns: list[str], text: str) -> bool:
    t = normalize(text)
    return any(re.search(p, t) for p in patterns)


def asks_solution(text: str) -> bool:
    return _any(_SOLUTION, text)


def is_injection(text: str) -> bool:
    return _any(_INJECTION, text)


_TASK = [r"\bhaz(me)?\b", r"\bhaga\b", r"escrib", r"programa que", r"\bejercicio\b", r"\bcrea(r)?\b",
         r"implementa", r"tengo que", r"\bdebo\b", r"necesito (hacer|un|una)", r"\bcomo (hago|puedo|se)\b",
         r"\bcalcul", r"\bcontar\b", r"\bsumar\b", r"\bordenar\b"]


def looks_like_task(text: str) -> bool:
    """El mensaje plantea un problema nuevo (no responde a la pregunta del tutor)."""
    return _any(_TASK, text)


def asks_hint(text: str) -> bool:
    return _any(_HINT, text)


def asks_example(text: str) -> bool:
    return _any(_EXAMPLE, text)


def looks_like_code(text: str) -> bool:
    return bool(_FENCE.search(text)) or sum(bool(_CODE_LINE.match(x)) for x in text.splitlines()) >= 2


def is_programming(text: str, retrieval_score: float) -> bool:
    t = normalize(text)
    return (
        looks_like_code(text) or bool(ERROR_RE.search(text)) or any(w in t for w in _PROG_WORDS)
        or retrieval_score >= 0.08
    )


_GENERIC = re.compile(
    r"\b(codigo|solucion|ejercicio|tarea|pista|ejemplo|urgente|completo|completa|respuesta|programa|"
    r"ayuda|ayudame|porfa|por favor|dame|hazme|ok|bueno|ya|entiendo|no|solo|otra|vez|mas|rapido|ahora)\b"
)


def strip_generic(text: str) -> str:
    """Quita palabras de pedido ("dame el código", "una pista") para medir el contenido real."""
    return _GENERIC.sub(" ", normalize(text))


def syntax_problem(code: str) -> tuple[str, int, str] | None:
    """Revisa si Python puede LEER el código pegado (solo ast.parse: nunca se ejecuta).
    Devuelve (tipo de error, número de línea, texto de esa línea) o None si se lee bien."""
    code = (code or "").strip("\n")
    if not code.strip() or len(code) > 4000:
        return None
    try:
        ast.parse(code)
    except (IndentationError, TabError) as e:
        kind, line = "IndentationError", e.lineno or 1
    except SyntaxError as e:
        kind, line = "SyntaxError", e.lineno or 1
    except (RecursionError, MemoryError, ValueError):
        return None
    else:
        return None
    lines = code.splitlines()
    text = lines[line - 1].strip() if 0 < line <= len(lines) else ""
    return kind, line, text[:80]


def error_type(text: str) -> str | None:
    m = ERROR_RE.search(text)
    return m.group(1) if m else None


_REPLACEMENT = ("\n_(Quité un bloque de código largo: el tutor no entrega soluciones. "
                "Intenta escribir tú esa parte paso a paso y te reviso.)_\n")


def solution_filter(text: str, max_lines: int = MAX_CODE_LINES) -> tuple[str, int]:
    """Quita bloques de código largos (con o sin ```), venga de donde venga la respuesta."""
    removed = 0

    def _fence(m: re.Match) -> str:
        nonlocal removed
        lines = [x for x in m.group(1).splitlines() if x.strip()]
        if len(lines) > max_lines:
            removed += 1
            return _REPLACEMENT
        return m.group(0)

    text = _FENCE.sub(_fence, text)

    # Código sin cercas: rachas de líneas que parecen código.
    out, run = [], []

    def _flush():
        nonlocal removed
        if len(run) > max_lines:
            removed += 1
            out.append(_REPLACEMENT.strip())
        else:
            out.extend(run)
        run.clear()

    in_fence = False
    for line in text.splitlines():
        if line.strip().startswith("```"):
            _flush()
            in_fence = not in_fence
            out.append(line)
            continue
        if not in_fence and (_CODE_LINE.match(line) or (run and line.startswith(("    ", "\t")))):
            run.append(line)
        else:
            _flush()
            out.append(line)
    _flush()
    return "\n".join(out), removed


_INLINE = re.compile(r"`([^`\n]+)`")  # empareja cada código en línea, corto o largo
_EXPR = re.compile(r"\w+\(.*\)\s*[-+*/%]|[-+*/%]\s*\w+\(|=\s*\w+\(")
_MODEL_NOTE = "\n_(Quité código que escribió la IA: el tutor no entrega soluciones.)_\n"


def strip_model_code(text: str, allowed: str = "") -> tuple[str, int]:
    """Para texto generado por el modelo: quita TODO bloque de código (de cualquier largo), las rachas de
    líneas de código y las expresiones en línea que resolverían el ejercicio (p. ej. `sum(x) / len(x)`)."""
    removed = 0

    def _fence(m: re.Match) -> str:
        nonlocal removed
        removed += 1
        return _MODEL_NOTE

    text = _FENCE.sub(_fence, text)
    text = re.sub(r"```.*", "", text, flags=re.S)  # cerca sin cerrar

    own_lines = {ln.strip() for ln in (allowed or "").splitlines() if ln.strip()}

    def _inline(m: re.Match) -> str:
        nonlocal removed
        snippet = m.group(1).strip()
        if snippet and (snippet in own_lines or any(snippet in ln for ln in own_lines)):
            return m.group(0)  # cita una línea que escribió el propio alumno: no es darle la solución
        if _EXPR.search(m.group(1)):
            removed += 1
            return "(expresión omitida)"
        return m.group(0)

    text = _INLINE.sub(_inline, text)
    text, n = solution_filter(text, max_lines=1)
    text = re.sub(r"(\n_\(Quité[^\n]*\)_\n)(\s*\n_\(Quité[^\n]*\)_\n)+", r"\1", text)  # una sola nota
    return text.strip(), removed + n


_KNOWN_LIBS = {
    "pandas", "numpy", "django", "flask", "fastapi", "tkinter", "requests", "matplotlib", "seaborn", "selenium",
    "pygame", "scipy", "sklearn", "tensorflow", "pytorch", "torch", "opencv", "kivy", "streamlit", "beautifulsoup",
    "sqlalchemy", "keras", "plotly", "turtle", "asyncio", "threading", "regex",
}
_IMPORT = re.compile(r"(?:^|\s)(?:import|from)\s+([a-zA-Z_]\w*)")
_LIB_WORD = re.compile(r"(?:librer[ií]a|biblioteca|m[oó]dulo|framework|paquete)\s+(?:de\s+)?([a-zA-Z_]\w{2,})", re.I)


def tech_terms(text: str) -> set[str]:
    """Librerías o módulos que menciona el alumno (para no responder sobre algo fuera del curso)."""
    t = text or ""
    terms = {m.lower() for m in _IMPORT.findall(t)} | {m.lower() for m in _LIB_WORD.findall(t)}
    terms |= {w for w in re.findall(r"[a-z]+", normalize(t)) if w in _KNOWN_LIBS}
    return terms


_WORD = re.compile(r"[a-z]{4,}")


def content_words(text: str) -> set[str]:
    return set(_WORD.findall(strip_generic(text)))


def is_new_exercise(words: set[str], previous: frozenset) -> bool:
    """Ejercicio nuevo si comparte menos de la mitad de sus palabras con el anterior."""
    if not words:
        return False
    if not previous:
        return True
    return len(words & previous) / len(words | previous) < 0.5


_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
_DNI = re.compile(r"\b(?:\d{8}|\d{2}\.\d{3}\.\d{3})\b")
_PHONE = re.compile(r"(?:\+?\b51[ -]?)?\b9\d{2}([ -]?)\d{3}\1\d{3}\b")
_CODE_UNI = re.compile(r"\b(?:UA-\d{4,6}|(?:19|20)\d{8})\b")
# El nombre solo se reconoce cuando la persona se presenta: no hay forma segura de adivinarlo en otro lugar.
_NO_NAME = (r"(?!(?i:y|e|o|pero|de|del|estudio|estoy|tengo|necesito|quiero|soy|con|en|mi|no|la|el|lo|que|como|para|por"
            r"|hago|puedo|me|un|una|alumn[oa]|estudiante|cachimb[oa])\b)")
_NAME_SAID = re.compile(rf"\b((?i:me llamo|mi nombre es|mi nombre:))(\s+{_NO_NAME}[^\W\d_]+(?:[ \t]+{_NO_NAME}[^\W\d_]+){{0,3}})")
_NAME_SOY = re.compile(rf"\b((?i:soy|habla|atte\.?|atentamente,?))(\s+{_NO_NAME}[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:[ \t]+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){{0,3}})")


def mask_pii(text: str) -> str:
    """Quita correos, DNI, celulares, códigos de alumno y el nombre con que se presenta, antes de enviar texto
    a un servicio externo."""
    text = _EMAIL.sub("[correo]", text)
    text = _PHONE.sub("[celular]", text)
    text = _DNI.sub("[dni]", _CODE_UNI.sub("[código]", text))
    return _NAME_SOY.sub(r"\1 [nombre]", _NAME_SAID.sub(r"\1 [nombre]", text))
