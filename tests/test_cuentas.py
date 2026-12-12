"""Cuentas creadas por el admin: clave temporal, cambio obligatorio y nada de claves en claro."""
from conftest import PWD, H, login


def _crear(client, username, role="alumno", carrera="Ingeniería de Sistemas"):
    login(client, "admin1")
    carreras = client.get("/api/admin/usuarios", headers=H).json()["carreras"]
    body = {"username": username, "role": role}
    if role == "alumno":
        body["carrera"] = carrera if carrera in carreras else carreras[0]
    r = client.post("/api/admin/usuarios", json=body, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def test_solo_admin_crea_cuentas(client):
    login(client, "consejero1")
    assert client.post("/api/admin/usuarios", json={"username": "xx1", "role": "alumno"}, headers=H).status_code == 403


def test_alumno_nuevo_debe_crear_su_contrasena(client):
    x = _crear(client, "saquino")
    assert x["estudiante_id"].startswith("UA-5") and x["clave_temporal"].startswith("Kallpa-")
    client.post("/api/logout", headers=H)
    r = client.post("/api/login", json={"username": "saquino", "password": x["clave_temporal"]}, headers=H)
    assert r.status_code == 200 and r.json()["debe_cambiar"] is True
    # Con la clave temporal no puede usar nada más
    assert client.get("/api/alumno/resumen", headers=H).status_code == 403
    assert client.get("/api/sesion", headers=H).json()["debe_cambiar"] is True
    # Reglas: distinta de la temporal, sin su usuario, mínimo 12
    bad = [x["clave_temporal"], "saquino-clave-larga", "corta"]
    for nueva in bad:
        assert client.post("/api/cambiar-clave", json={"actual": x["clave_temporal"], "nueva": nueva}, headers=H).status_code == 422
    assert client.post("/api/cambiar-clave", json={"actual": "otra-cosa-123", "nueva": "Mi-clave-propia-2026"},
                       headers=H).status_code == 401
    assert client.post("/api/cambiar-clave", json={"actual": x["clave_temporal"], "nueva": "Mi-clave-propia-2026"},
                       headers=H).status_code == 200
    r = client.get("/api/alumno/resumen", headers=H)
    assert r.status_code == 200 and r.json()["ciclo"] == 1 and r.json()["bienvenida"] is True
    # La temporal ya no sirve
    client.post("/api/logout", headers=H)
    assert client.post("/api/login", json={"username": "saquino", "password": x["clave_temporal"]}, headers=H).status_code == 401


def test_usuario_repetido_y_nombre_invalido(client):
    _crear(client, "gpuma")
    assert client.post("/api/admin/usuarios", json={"username": "gpuma", "role": "alumno", "carrera": "x"},
                       headers=H).status_code in (409, 422)
    assert client.post("/api/admin/usuarios", json={"username": "Juan Pérez", "role": "docente"}, headers=H).status_code == 422


def test_restablecer_y_auditoria_sin_claves(client):
    x = _crear(client, "wpajuelo", role="docente")
    r = client.post("/api/admin/usuarios/wpajuelo/restablecer", headers=H)
    assert r.status_code == 200 and r.json()["clave_temporal"] != x["clave_temporal"]
    log = client.get("/api/admin/auditoria", headers=H).text
    assert x["clave_temporal"] not in log and r.json()["clave_temporal"] not in log
    estados = {u["username"]: u["estado"] for u in client.get("/api/admin/usuarios", headers=H).json()["usuarios"]}
    assert estados["wpajuelo"] == "debe crear su contraseña" and estados["admin1"] == "activa"
    assert client.post("/api/admin/usuarios/admin1/restablecer", headers=H).status_code == 422
    login(client, "admin1")
    assert PWD
