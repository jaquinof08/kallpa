"""Guardar y cargar modelos con verificación de integridad.

joblib usa pickle, que puede ejecutar código si el archivo fue manipulado. Por eso:
1) solo cargamos archivos de la carpeta artifacts/ que el propio proyecto generó, y
2) verificamos su huella SHA-256 contra el registro escrito al entrenar.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import joblib

from kallpa.config import ARTIFACTS

REGISTRY = ARTIFACTS / "registro_modelos.json"


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _registry() -> dict:
    return json.loads(REGISTRY.read_text("utf-8")) if REGISTRY.is_file() else {}


def save(obj, name: str) -> Path:
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    path = ARTIFACTS / f"{name}.joblib"
    joblib.dump(obj, path)
    reg = _registry()
    reg[name] = {"archivo": path.name, "sha256": _sha256(path)}
    REGISTRY.write_text(json.dumps(reg, indent=2), "utf-8")
    return path


def load(name: str):
    if not name.replace("_", "").isalnum():
        raise ValueError("nombre de artefacto inválido")
    path = (ARTIFACTS / f"{name}.joblib").resolve()
    if path.parent != ARTIFACTS.resolve():
        raise ValueError("ruta fuera de artifacts/")
    expected = _registry().get(name, {}).get("sha256")
    if not expected or not path.is_file():
        raise FileNotFoundError(f"Artefacto '{name}' no encontrado. Ejecuta: python -m kallpa.cli train")
    if _sha256(path) != expected:
        raise RuntimeError(f"El artefacto '{name}' no coincide con su huella SHA-256. No se carga.")
    # Archivo propio, verificado arriba con su huella SHA-256.
    return joblib.load(path)  # nosec B301
