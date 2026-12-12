"""Proveedores de IA con respaldo automático: Groq (nube) → Ollama (local/Colab) → offline.

Se llama a las APIs por HTTP con httpx (sin SDKs extra = menos dependencias que vigilar).
Las claves nunca se registran en logs ni se devuelven al navegador.
"""
from __future__ import annotations

import logging
import threading
import time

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


class _Stats:
    """Métricas en memoria (sin contenido de mensajes): cuántas llamadas, cuánto tardan y cuántas fallan."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.data: dict[str, dict] = {}

    def add(self, name: str, ms: float, ok: bool) -> None:
        with self.lock:
            d = self.data.setdefault(name, {"llamadas": 0, "fallos": 0, "ms": []})
            d["llamadas"] += 1
            d["fallos"] += 0 if ok else 1
            d["ms"] = (d["ms"] + [ms])[-200:]

    def snapshot(self) -> dict:
        with self.lock:
            out = {}
            for name, d in self.data.items():
                ms = sorted(d["ms"])
                out[name] = {"llamadas": d["llamadas"], "fallos": d["fallos"],
                             "mediana_ms": round(ms[len(ms) // 2]) if ms else None,
                             "p90_ms": round(ms[int(len(ms) * 0.9)]) if ms else None}
            return out


STATS = _Stats()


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
        t0 = time.perf_counter()
        try:
            text = fn(messages, s)
            STATS.add(name, (time.perf_counter() - t0) * 1000, True)
            return text, name
        except (httpx.HTTPError, ProviderError, ValueError, KeyError) as exc:
            STATS.add(name, (time.perf_counter() - t0) * 1000, False)
            log.warning("proveedor %s no disponible: %s", name, type(exc).__name__ if isinstance(
                exc, httpx.HTTPError) else exc)
    return None, "offline"
