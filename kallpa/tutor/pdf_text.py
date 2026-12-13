"""Texto de los PDF que suben los docentes (sílabos, guías, separatas) para que el tutor los cite.

Seguridad: el PDF es un archivo no confiable. Solo se lee su texto con pypdf (puro Python, versión fijada por
huella); nunca se ejecuta nada del archivo, se rechaza lo que no empieza como PDF y hay topes de tamaño y páginas.
"""
from __future__ import annotations

import io
import re

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 200
MIN_TEXT = 200          # menos que esto en todo el PDF = probablemente escaneado (solo imagen)
_CTRL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_SEMANA = re.compile(r"^\s*(semana|unidad|sesi[oó]n|cap[ií]tulo|tema)\s+\d+\b.*$", re.I | re.M)


def extract(data: bytes, titulo: str) -> tuple[str, int]:
    """Devuelve (markdown, páginas). Cada página o bloque de páginas cortas es una sección «## … · pág. N»
    para que el tutor cite la página exacta."""
    from pypdf import PdfReader
    from pypdf.errors import PdfReadError

    if len(data) > MAX_BYTES:
        raise ValueError("El PDF pesa más de 10 MB. Divídelo o súbelo por partes.")
    if not data.lstrip()[:5] == b"%PDF-":
        raise ValueError("El archivo no es un PDF válido.")
    try:
        reader = PdfReader(io.BytesIO(data), strict=False)
        if reader.is_encrypted and not reader.decrypt(""):
            raise ValueError("El PDF tiene contraseña. Sube una versión sin protección.")
        n = len(reader.pages)
        if n > MAX_PAGES:
            raise ValueError(f"El PDF tiene {n} páginas; el máximo es {MAX_PAGES}. Súbelo por partes.")
        pages = [_clean(p.extract_text() or "") for p in reader.pages]
    except ValueError:
        raise
    except (PdfReadError, Exception) as exc:  # noqa: BLE001 - un PDF dañado no debe tumbar el servidor
        raise ValueError("No se pudo leer el PDF: parece dañado. Prueba exportarlo de nuevo.") from exc
    if sum(len(p) for p in pages) < MIN_TEXT:
        raise ValueError("Este PDF no tiene texto que se pueda leer (parece escaneado o solo imágenes). "
                         "Súbelo exportado desde Word o Google Docs.")
    sections, buf, start = [], "", 1
    for i, text in enumerate(pages, start=1):
        if not text:
            continue
        if buf and (len(buf) + len(text) > 1800 or _SEMANA.match(text)):  # una semana nueva abre sección
            sections.append(_section(titulo, start, i - 1, buf))
            buf, start = "", i
        if not buf:
            start = i
        buf += text + "\n\n"
    if buf.strip():
        sections.append(_section(titulo, start, len(pages), buf))
    return f"# {titulo}\n\n" + "\n\n".join(sections), len(pages)


def _clean(text: str) -> str:
    text = _CTRL.sub(" ", text).replace("\r", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"-\n(?=[a-záéíóúñ])", "", text)        # palabras cortadas al final de línea
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"^#+", "", text, flags=re.M)              # el texto del PDF no puede crear secciones falsas
    return text.strip()


def _section(titulo: str, a: int, b: int, body: str) -> str:
    pag = f"pág. {a}" if a == b else f"págs. {a}–{b}"
    m = _SEMANA.search(body)
    tema = f" · {m.group(0).strip()[:60]}" if m else ""
    return f"## {titulo} · {pag}{tema}\n{body.strip()}"
