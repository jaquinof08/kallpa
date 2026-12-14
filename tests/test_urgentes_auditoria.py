"""Arreglos urgentes de la auditoría: tamaño de envíos, pedidos de ayuda, clave del administrador y datos personales."""
import base64
import dataclasses

from conftest import PWD, H, login
from pdf_min import _pdf
from sqlalchemy import select

from kallpa import db, pipeline
from kallpa.tutor import guards
from kallpa.web.security import hash_password, verify_password


def _subir(client, pdf):
    return client.post("/api/docente/materiales/pdf", headers=H, json={
        "curso_id": "PROG1", "titulo": "Sílabo grande", "pdf_base64": base64.b64encode(pdf).decode()})


def _partes(n):
    yield b'{"mensaje":"'
    for _ in range(n):
        yield b"a" * 10_000
    yield b'"}'


def test_docente_sube_pdf_y_texto_grandes(client):
    login(client, "docente1")
    pdf = _pdf([f"Semana {i}\n" + "contenido de la clase de programacion\n" * 25 for i in range(120)])
    r = _subir(client, pdf)
    assert len(pdf) > 100_000 and r.status_code == 200, r.text
    client.post(f"/api/docente/materiales/{r.json()['id']}/quitar", headers=H)
    r = client.post("/api/docente/materiales", headers=H, json={
        "curso_id": "PROG1", "titulo": "Guía larga", "contenido": "palabra de prueba " * 8000})
    assert r.status_code == 200, r.text
    client.post(f"/api/docente/materiales/{r.json()['id']}/quitar", headers=H)
    assert _subir(client, b"%PDF-" + b"0" * 12_000_000).status_code == 413


def test_solo_el_docente_puede_enviar_archivos_grandes(client):
    login(client, "alumno1")
    assert _subir(client, b"%PDF-" + b"0" * 200_000).status_code == 413
    client.post("/api/logout", headers=H)
    r = _subir(client, b"%PDF-" + b"0" * 200_000)
    assert r.status_code == 413 and "content-security-policy" in r.headers


def test_envio_por_partes_tambien_tiene_tope(client):
    login(client, "alumno1")
    h = H | {"content-type": "application/json"}
    assert client.post("/api/chat", content=_partes(50), headers=h).status_code == 413
    ok = client.post("/api/chat", content=iter([b'{"mensaje":', b'"hola"}']), headers=h)
    assert ok.status_code == 200, ok.text


def test_pedir_ayuda_siempre_se_ve_y_no_se_repite(client):
    login(client, "alumno1")
    me = client.get("/api/me").json()["estudiante_id"]
    for _ in range(6):
        for resp in ("ayuda", "hablar"):
            assert client.post("/api/alumno/checkin", json={"respuesta": resp}, headers=H).status_code == 200
    login(client, "consejero1")
    mias = [d["nivel"] for d in client.get("/api/consejero/derivaciones").json() if d["estudiante_id"] == me]
    assert mias.count("ayuda") == 1 and mias.count("solicitada") == 1


def test_admin_no_conserva_la_clave_demo_en_produccion(client, monkeypatch):
    real = pipeline.get_settings()
    assert pipeline.secure_admin() is False  # en tu PC y en las pruebas no molesta
    monkeypatch.setattr(pipeline, "get_settings", lambda: dataclasses.replace(real, env="prod", demo_password=PWD))
    login(client, "admin1")
    try:
        assert pipeline.secure_admin() is True
        assert client.get("/api/admin/usuarios").status_code == 401  # la sesión anterior se cierra
        assert login(client, "admin1").json()["debe_cambiar"] is True
        assert client.get("/api/admin/usuarios").status_code == 403
        r = client.post("/api/cambiar-clave", json={"actual": PWD, "nueva": "Clave-Propia-Larga-9"}, headers=H)
        assert r.status_code == 200 and client.get("/api/admin/usuarios").status_code == 200
        assert pipeline.secure_admin() is False  # ya tiene clave propia: no se vuelve a pedir
        with db.session() as s:
            demo = s.scalar(select(db.User).where(db.User.username == "alumno1"))
            assert verify_password(PWD, demo.password_hash) and not demo.debe_cambiar_clave
    finally:
        with db.session() as s:
            u = s.scalar(select(db.User).where(db.User.username == "admin1"))
            u.password_hash, u.debe_cambiar_clave = hash_password(PWD), False
            s.commit()


def test_se_tapan_mas_datos_personales():
    t = guards.mask_pii("Soy Ana Torres, dni 70.123.456, cel +51 987 654 321, código 2021001234, ana@uni.pe")
    for dato in ("Ana", "Torres", "70.123", "987", "2021001234", "ana@"):
        assert dato not in t
    assert guards.mask_pii("me llamo ana torres y no entiendo los bucles") == "me llamo [nombre] y no entiendo los bucles"
    for igual in ("soy de primer ciclo", "Soy Alumno de Sistemas", "for i in range(2000): print(i)"):
        assert guards.mask_pii(igual) == igual
