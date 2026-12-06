"""Proveedores de IA con respaldo automático: Groq (nube) → Ollama (local/Colab) → offline.

Se llama a las APIs por HTTP con httpx (sin SDKs extra = menos dependencias que vigilar).
Las claves nunca se registran en logs ni se devuelven al navegador.
"""
from __future__ import annotations

import logging

import httpx

from kallpa.config import Settings, get_settings

log = logging.getLogger("kallpa.llm")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


class ProviderError(RuntimeError):
    pass


def _groq(messages: list[dict], s: Settings) -> str:
    if not s.groq_api_key:
        raise ProviderError("sin GROQ_API_KEY")
    r = httpx.post(
        GROQ_URL,
        headers={"Authorization": f"Bearer {s.groq_api_key}", "Content-Type": "application/json"},
        json={"model": s.groq_model, "messages": messages, "temperature": 0.3, "max_tokens": 1500},
        timeout=s.llm_timeout_s,
    )
    if r.status_code != 200:
        raise ProviderError(f"groq HTTP {r.status_code}")
    content = (r.json().get("choices") or [{}])[0].get("message", {}).get("content") or ""
    if not content.strip():
        raise ProviderError("groq respuesta vacía")
    return content


def _ollama(messages: list[dict], s: Settings) -> str:
    url = s.ollama_url.rstrip("/")
    if not url.startswith(("http://127.0.0.1", "http://localhost", "https://")):
        raise ProviderError("OLLAMA_URL debe ser local o https")
    r = httpx.post(
        f"{url}/api/chat",
        json={"model": s.ollama_model, "messages": messages, "stream": False, "think": False,
              "options": {"temperature": 0.3, "num_predict": 600}},
        timeout=s.llm_timeout_s * 2,
    )
    if r.status_code != 200:
        raise ProviderError(f"ollama HTTP {r.status_code}")
    content = r.json().get("message", {}).get("content") or ""
    if not content.strip():
        raise ProviderError("ollama respuesta vacía")
    return content


PROVIDERS = {"groq": _groq, "ollama": _ollama}


def complete(messages: list[dict], settings: Settings | None = None,
             chain: list[str] | None = None) -> tuple[str | None, str]:
    """Devuelve (texto, proveedor). Si todos fallan, (None, 'offline'): el llamador usa la respuesta fija."""
    s = settings or get_settings()
    for name in chain or s.provider_chain():
        if name == "offline":
            return None, "offline"
        fn = PROVIDERS.get(name)
        if fn is None:
            continue
        try:
            return fn(messages, s), name
        except (httpx.HTTPError, ProviderError, ValueError, KeyError) as exc:
            log.warning("proveedor %s no disponible: %s", name, type(exc).__name__ if isinstance(
                exc, httpx.HTTPError) else exc)
    return None, "offline"
