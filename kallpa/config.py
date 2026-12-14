"""Configuración central. Lee variables de entorno y, en desarrollo, un archivo .env.

Ningún secreto vive en el código: claves y contraseñas solo llegan por variables de entorno.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PKG = Path(__file__).resolve().parent
ARTIFACTS = ROOT / "artifacts"
REPORTS = ROOT / "reports"


def _load_dotenv(path: Path) -> None:
    """Lector mínimo de .env (sin dependencias). No sobrescribe variables ya definidas."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


_load_dotenv(ROOT / ".env")


def _csv(name: str, default: str) -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


@dataclass(frozen=True)
class Settings:
    env: str = field(default_factory=lambda: os.getenv("KALLPA_ENV", "dev"))
    llm_provider: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "offline"))
    llm_fallbacks: list[str] = field(default_factory=lambda: _csv("LLM_FALLBACKS", "offline"))
    groq_api_key: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    groq_model: str = field(default_factory=lambda: os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"))
    ollama_url: str = field(default_factory=lambda: os.getenv("OLLAMA_URL", "http://127.0.0.1:11434"))
    ollama_model: str = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "qwen3.5:2b"))
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///kallpa.db"))
    pseudo_key: str = field(default_factory=lambda: os.getenv("KALLPA_PSEUDO_KEY", ""))
    demo_password: str = field(default_factory=lambda: os.getenv("KALLPA_DEMO_PASSWORD", ""))
    claves_demo: bool = field(default_factory=lambda: os.getenv("KALLPA_CLAVES_DEMO", "1") != "0")
    allowed_hosts: list[str] = field(
        default_factory=lambda: _csv("KALLPA_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver")
        + _csv("RENDER_EXTERNAL_HOSTNAME", "")  # Render define esta variable con el dominio del servicio
    )
    llm_timeout_s: float = 25.0

    @property
    def is_prod(self) -> bool:
        return self.env == "prod"

    def provider_chain(self) -> list[str]:
        chain = [self.llm_provider, *self.llm_fallbacks]
        if "offline" not in chain:
            chain.append("offline")  # siempre hay una respuesta segura al final
        seen: list[str] = []
        for p in chain:
            if p not in seen:
                seen.append(p)
        return seen


def get_settings() -> Settings:
    return Settings()
