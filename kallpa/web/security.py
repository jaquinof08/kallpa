"""Seguridad web: contraseñas con scrypt, tokens de sesión, límite de solicitudes y cabeceras."""
from __future__ import annotations

import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque

# --- Contraseñas (scrypt, de la librería estándar: sin dependencias extra) ----------------------
_N, _R, _P = 2**14, 8, 1
MIN_PASSWORD = 12


def hash_password(password: str) -> str:
    if len(password) < MIN_PASSWORD:
        raise ValueError(f"La contraseña debe tener al menos {MIN_PASSWORD} caracteres.")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f"scrypt${_N}${_R}${_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt, digest = stored.split("$")
        if algo != "scrypt":
            return False
        calc = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p),
                              dklen=len(bytes.fromhex(digest)))
        return hmac.compare_digest(calc.hex(), digest)
    except (ValueError, TypeError):
        return False


_DUMMY = None


def dummy_verify(password: str) -> None:
    """Gasta el mismo tiempo cuando el usuario no existe (evita adivinar usuarios por tiempo)."""
    global _DUMMY
    if _DUMMY is None:
        _DUMMY = hash_password(secrets.token_urlsafe(16))
    verify_password(password, _DUMMY)


# --- Tokens de sesión ----------------------------------------------------------------------------
def new_token() -> tuple[str, str]:
    """Devuelve (token para la cookie, hash para la base de datos)."""
    token = secrets.token_urlsafe(32)
    return token, token_hash(token)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# --- Límite de solicitudes (ventana deslizante en memoria; suficiente para una instancia) --------
class RateLimiter:
    def __init__(self):
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window_s: float) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window_s:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            if len(self._hits) > 20000:  # evita crecer sin límite
                self._hits.clear()
            return True


# Fotos de la portada: se sirven desde la CDN de Unsplash (licencia libre, así lo recomienda Unsplash).
# Solo se permite ese dominio y solo para imágenes; scripts y estilos siguen siendo únicamente propios.
SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://images.unsplash.com; "
        "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cache-Control": "no-store",
}


# --- Seudonimización para datos reales (si la universidad entrega datos oficiales) -------------
def pseudonymize(real_id: str, key: str) -> str:
    """HMAC-SHA256 con clave secreta: el mismo alumno siempre recibe el mismo seudónimo, y sin la
    clave no se puede volver al código real."""
    if len(key) < 32:
        raise ValueError("KALLPA_PSEUDO_KEY debe tener al menos 32 caracteres.")
    return "UA-" + hmac.new(key.encode(), real_id.strip().encode(), hashlib.sha256).hexdigest()[:12]
