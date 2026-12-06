"""Búsqueda en documentos (RAG) con TF-IDF de palabras y de caracteres. Liviano: no necesita GPU ni Ollama."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

STOP = sorted({
    "a", "al", "algo", "como", "con", "cual", "de", "del", "el", "ella", "en", "es", "esa", "ese", "esta",
    "este", "esto", "hay", "la", "las", "le", "lo", "los", "me", "mi", "mis", "muy", "no", "o", "para",
    "pero", "por", "que", "se", "si", "sin", "su", "sus", "te", "tu", "un", "una", "y", "ya", "yo", "quien",
    "cuanto", "cuando", "donde", "dame", "porfa", "hola", "explicame", "cuentame", "puedo", "quiero",
})


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in text if not unicodedata.combining(c))


@dataclass
class Chunk:
    doc: str        # título del documento
    section: str    # título de la sección
    text: str
    path: str

    @property
    def cite(self) -> str:
        return f"[{self.doc} · {self.section}]"


def parse_markdown(content: str, default_title: str, name: str) -> list[Chunk]:
    """Divide un documento en secciones "## ". Si no tiene secciones (texto simple), lo parte en bloques."""
    content = content.replace("\r\n", "\n")
    title_m = re.search(r"^# (.+)$", content, re.M)
    title = title_m.group(1).strip() if title_m else default_title
    chunks: list[Chunk] = []
    for m in re.finditer(r"^## (.+?)\n(.*?)(?=^## |\Z)", content, re.M | re.S):
        body = re.sub(r"^>.*$", "", m.group(2).strip(), flags=re.M).strip()
        if body:
            chunks.append(Chunk(title, m.group(1).strip(), body, name))
    if not chunks:  # texto sin secciones: bloques de ~700 caracteres respetando párrafos
        text = re.sub(r"^# .+$", "", content, flags=re.M).strip()
        block, n = "", 1
        for para in re.split(r"\n\s*\n", text):
            if block and len(block) + len(para) > 700:
                chunks.append(Chunk(title, f"Parte {n}", block.strip(), name))
                block, n = "", n + 1
            block += para.strip() + "\n\n"
        if block.strip():
            chunks.append(Chunk(title, f"Parte {n}", block.strip(), name))
    return chunks


def load_markdown(folder: Path) -> list[Chunk]:
    chunks: list[Chunk] = []
    for path in sorted(folder.glob("*.md")):
        chunks += parse_markdown(path.read_text("utf-8"), path.stem, path.name)
    return chunks


class Retriever:
    def __init__(self, folder: Path | None = None, chunks: list[Chunk] | None = None):
        self.chunks = (chunks or []) + (load_markdown(folder) if folder else [])
        if not self.chunks:
            raise ValueError("Sin documentos")
        # Palabras (peso 0.75) + caracteres (0.25): los caracteres toleran faltas de ortografía,
        # pero solos dan puntajes altos a textos sin relación.
        self.words = TfidfVectorizer(preprocessor=normalize, ngram_range=(1, 2), sublinear_tf=True,
                                     stop_words=STOP)
        self.chars = TfidfVectorizer(preprocessor=normalize, analyzer="char_wb", ngram_range=(3, 5),
                                     sublinear_tf=True)
        docs = [f"{c.doc} {c.section} {c.doc} {c.text}" for c in self.chunks]
        self.mw = self.words.fit_transform(docs)
        self.mc = self.chars.fit_transform(docs)
        self.stems = {t[:5] for d in docs for t in re.findall(r"[a-z]+", normalize(d)) if len(t) >= 4}

    def scores(self, query: str) -> tuple[np.ndarray, np.ndarray]:
        w = (self.mw @ self.words.transform([query]).T).toarray().ravel()
        c = (self.mc @ self.chars.transform([query]).T).toarray().ravel()
        return w, c

    def search(self, query: str, k: int = 3) -> list[tuple[Chunk, float]]:
        w, c = self.scores(query)
        scores = 0.75 * w + 0.25 * c
        order = np.argsort(-scores)[:k]
        return [(self.chunks[i], float(scores[i])) for i in order]

    def knows(self, term: str) -> bool:
        return normalize(term)[:5] in self.stems

    def unknown_terms(self, query: str, min_len: int = 6) -> list[str]:
        """Palabras importantes de la pregunta que no aparecen en ningún documento (p. ej. "comedor")."""
        tokens = [t for t in re.findall(r"[a-z]+", normalize(query)) if len(t) >= min_len and t not in STOP]
        return [t for t in tokens if t[:5] not in self.stems]

    def word_score(self, query: str) -> float:
        return float(self.scores(query)[0].max())

    def section(self, doc: str, section: str) -> Chunk | None:
        for c in self.chunks:
            if c.doc == doc and c.section == section:
                return c
        return None
