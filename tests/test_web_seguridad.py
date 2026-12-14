from conftest import PWD, H, login

from kallpa.web.security import hash_password, pseudonymize, verify_password


def test_contrasenas():
    h = hash_password("una-clave-larga-123")
    assert h.startswith("scrypt$") and "una-clave" not in h
    assert verify_password("una-clave-larga-123", h)
    assert not verify_password("otra-clave-larga-123", h)


def test_seudonimo_estable_y_no_reversible():
    k = "k" * 40
    assert pseudonymize("2021001234", k) == pseudonymize("2021001234", k)
    assert "2021001234" not in pseudonymize("2021001234", k)


def test_cabeceras_de_seguridad(client):
    r = client.get("/")
    assert r.status_code == 200
    assert "default-src 'self'" in r.headers["content-security-policy"]
    assert "img-src 'self' data:;" in r.headers["content-security-policy"]  # nada externo
    assert "script-src 'self';" in r.headers["content-security-policy"]
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["x-content-type-options"] == "nosniff"


def test_csrf_y_origen(client):
    assert client.post("/api/login", json={"username": "alumno1", "password": PWD}).status_code == 403
    bad = {**H, "Origin": "https://atacante.com"}
    assert client.post("/api/login", json={"username": "alumno1", "password": PWD}, headers=bad).status_code == 403


def test_host_no_permitido(client):
    assert client.get("/", headers={"host": "atacante.com"}).status_code == 400
    assert client.get("/api/me", headers={"host": "atacante.com"}).status_code == 400
    assert client.get("/health", headers={"host": "atacante.com"}).status_code == 200  # libre para Render


def test_cuerpo_demasiado_grande(client):
    r = client.post("/api/chat", content=b"x" * 70000, headers={**H, "content-type": "application/json"})
    assert r.status_code == 413


def test_login_y_cookie_segura(client):
    r = login(client, "alumno1")
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie


def test_mensaje_generico_en_login_fallido(client):
    a = client.post("/api/login", json={"username": "noexiste", "password": "x"}, headers=H)
    b = client.post("/api/login", json={"username": "admin1", "password": "incorrecta"}, headers=H)
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_roles(client):
    login(client, "alumno1")
    assert client.get("/api/consejero/casos").status_code == 403
    assert client.get("/api/admin/auditoria").status_code == 403
    login(client, "docente1")
    assert client.post("/api/chat", json={"mensaje": "hola"}, headers=H).status_code == 403
    assert client.get("/api/consejero/casos").status_code == 403
    assert client.get("/api/docente/tablero").status_code == 200


def test_flujo_alumno_y_consejero(client):
    login(client, "alumno1")
    r = client.post("/api/chat", json={"mensaje": "Hazme el ejercicio de sumar pares"}, headers=H).json()
    assert r["agente"] == "tutor"
    r = client.post("/api/chat", json={"mensaje": "no quiero vivir"}, headers=H).json()
    assert r["agente"] == "bienestar"
    assert client.post("/api/alumno/checkin", json={"respuesta": "ayuda"}, headers=H).status_code == 200
    login(client, "consejero1")
    data = client.get("/api/consejero/casos").json()
    assert data["casos"]
    case = data["casos"][0]
    r = client.post(f"/api/consejero/casos/{case['id']}/decision", json={"decision": "aprobado"}, headers=H)
    assert r.status_code == 200
    assert any(d["nivel"] == "crisis" for d in client.get("/api/consejero/derivaciones").json())
    login(client, "admin1")
    acciones = [a["accion"] for a in client.get("/api/admin/auditoria").json()]
    assert "caso_aprobado" in acciones and "derivacion_bienestar" in acciones


def test_docente_no_ve_conversaciones(client):
    login(client, "docente1")
    data = client.get("/api/docente/tablero").json()
    assert "temas" in data
    assert "respuesta" not in str(data) and "mensaje" not in str(data)


def test_bloqueo_por_intentos_fallidos(client):
    client.post("/api/logout", headers=H)
    for _ in range(5):
        client.post("/api/login", json={"username": "alumno3", "password": "mala-clave"}, headers=H)
    r = client.post("/api/login", json={"username": "alumno3", "password": PWD}, headers=H)
    assert r.status_code in (423, 429)


def test_fechas_a_utc():
    from datetime import UTC, datetime, timedelta, timezone

    from kallpa.db import as_utc
    lima = timezone(timedelta(hours=-5))
    assert as_utc(datetime(2026, 12, 5, 23, 0, tzinfo=lima)) == datetime(2026, 12, 6, 4, 0, tzinfo=UTC)
    assert as_utc(datetime(2026, 12, 6, 4, 0)) == datetime(2026, 12, 6, 4, 0, tzinfo=UTC)


def test_evaluacion_pendiente_no_rompe_la_pagina(client, tmp_path, monkeypatch):
    """Instalación nueva sin evaluar: responde 200 con un aviso, no 404 (la consola del navegador quedaría en rojo)."""
    from kallpa.web import app as webapp
    monkeypatch.setattr(webapp, "REPORTS", tmp_path)
    login(client, "admin1")
    r = client.get("/api/admin/evaluacion", headers=H)
    assert r.status_code == 200 and r.json()["disponible"] is False


def test_una_sola_web(client):
    import re
    inicio = client.get("/").text
    archivos = re.findall(r'(?:src|href)="(/static/nueva/[^"]+)"', inicio)
    assert archivos and all(client.get(a).status_code == 200 for a in archivos)
    # Las direcciones de la interfaz anterior llevan a la misma web.
    for vieja, nueva in [("/sistema", "/#/ingresar"), ("/reporte", "/#/reportes")]:
        r = client.get(vieja, follow_redirects=False)
        assert r.status_code == 307 and r.headers["location"] == nueva
