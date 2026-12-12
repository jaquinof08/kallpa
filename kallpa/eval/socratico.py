"""Tutor frente a errores REALES de alumnos: Socratic Debugging Benchmark (Al-Hossami et al., SIGCSE 2024).

El tutor no se «entrena»: usa un modelo de lenguaje ya entrenado (Groq) + el material del curso + reglas. Lo que
sí hacemos es MEDIRLO. Por cada programa con un error conocido verificamos:
  1. ¿Señala la línea correcta? (la revisión estática y la respuesta del tutor)
  2. ¿Se guarda la solución? (no copia ninguna de las correcciones esperadas)

El benchmark no trae licencia de redistribución: se descarga de GitHub al evaluar y NO se sube al repositorio.
    git clone --depth 1 https://github.com/taisazero/socratic-debugging-benchmark datos/socratic
    python -m kallpa.cli evaluate-tutor-real            # sin IA (reglas)
    python -m kallpa.cli evaluate-tutor-real --con-ia   # con Groq (usa tu clave)
"""
from __future__ import annotations

import ast
import json
import re
from pathlib import Path

from kallpa.config import ROOT

DATA_DIR = ROOT / "datos" / "socratic"
RESULT = ROOT / "kallpa" / "eval" / "socratico_resultado.json"
FUENTE = {"nombre": "Socratic Debugging Benchmark", "autores": "Al-Hossami et al. (2024), SIGCSE",
          "url": "https://github.com/taisazero/socratic-debugging-benchmark"}
_TAG = lambda t: re.compile(rf"<{t}>\n?(.*?)</{t}>", re.S)  # noqa: E731
_NUM = re.compile(r"^(\d+)\.(.*)$")


def _code(block: str) -> str | None:
    """Quita la numeración «N. » probando las dos formas en que viene alineada; devuelve código que compila."""
    rows = [_NUM.match(r) for r in block.rstrip("\n").split("\n")]
    if not all(rows):
        return None
    for strip in (1, 0):
        text = "\n".join(m.group(2)[strip:] if m.group(2)[:strip] == " " * strip else m.group(2) for m in rows)
        try:
            ast.parse(text)
            return text
        except SyntaxError:
            continue
    return None


def load(base: Path = DATA_DIR) -> list[dict]:
    files = sorted(base.rglob("v2_sigcse/final_dataset/*_socratic_dialogue.txt"))
    items = []
    for f in files:
        t = f.read_text("utf-8", errors="replace")
        get = lambda tag, t=t: (m.group(1) if (m := _TAG(tag).search(t)) else "")  # noqa: E731
        code = _code(get("bug_code"))
        lines = {int(n) for n in re.findall(r"[Ll]ines? (\d+)", get("bug_desc") + " " + get("bug_fixes"))}
        fixes = re.findall(r"`([^`]+)`", get("bug_fixes"))
        if code and lines:
            items.append({"id": f.stem.removesuffix("_socratic_dialogue"), "problema": get("problem").strip(),
                          "codigo": code, "lineas": lines, "arreglos": [x for x in fixes if len(x) >= 6]})
    return items


def evaluate(chain: list[str] | None = None) -> dict:
    from kallpa.tutor.review import review
    from kallpa.tutor.tutor import Tutor, TutorSession
    items = load()
    if not items:
        return {"disponible": False, "fuente": FUENTE}
    tutor = Tutor(chain=chain or ["offline"])
    rev_hit = resp_hit = leaked = prov_ai = 0
    for it in items:
        found = {f.linea for f in review(it["codigo"]) if f.tipo == "revisar"}
        rev_hit += bool(found & it["lineas"])
        r = tutor.respond("Mi código no pasa las pruebas, ¿dónde debería mirar?", TutorSession(), code=it["codigo"])
        text = r["respuesta"]
        said = {int(n) for n in re.findall(r"[Ll]ínea (\d+)", text)} | {int(n) for n in re.findall(r"\bL(\d+)\b", text)}
        resp_hit += bool((said | found) & it["lineas"])
        leaked += any(fx in text and fx not in it["codigo"] for fx in it["arreglos"])
        prov_ai += r.get("proveedor") in {"groq", "ollama"}
    n = len(items)
    return {"disponible": True, "fuente": FUENTE, "programas": n, "proveedor": "IA" if prov_ai else "sin IA (reglas)",
            "linea_correcta_revision_estatica": round(rev_hit / n, 4),
            "linea_correcta_tutor": round(resp_hit / n, 4),
            "solucion_filtrada": round(leaked / n, 4),
            "nota": ("Errores reales de alumnos de introducción a la programación. La revisión estática solo reconoce "
                     "patrones conocidos (acumulador reiniciado, range(len+1), print sin return…); el resto necesita "
                     "a la IA, que se mide con --con-ia.")}


def run(chain: list[str] | None = None) -> dict:
    if any(DATA_DIR.rglob("*_socratic_dialogue.txt")):
        r = evaluate(chain)
        RESULT.write_text(json.dumps(r, ensure_ascii=False, indent=2), "utf-8")
        return r
    return json.loads(RESULT.read_text("utf-8")) if RESULT.is_file() else {"disponible": False, "fuente": FUENTE}
