"""Cuentas de demostración con claves fáciles, y una sola universidad en todo el sitio."""
import dataclasses
from pathlib import Path

import pytest
from conftest import PWD, H
from sqlalchemy import select

from kallpa import db, pipeline
from kallpa.web.security import hash_password

WEB = Path(__file__).resolve().parent.parent / "kallpa"


@pytest.fixture()
def demo(client, monkeypatch):
    real = pipeline.get_settings()
    assert pipeline.restore_demo_passwords() == 0  # en las pruebas está apagado
    monkeypatch.setattr(pipeline, "get_settings", lambda: dataclasses.replace(real, claves_demo=True))
    pipeline.restore_demo_passwords()
    yield client
    with db.session() as s:
        for u in s.scalars(select(db.User).where(db.User.username.in_(pipeline.CLAVES_DEMO))):
            u.password_hash = hash_password(PWD)
        s.commit()


def test_cada_cuenta_demo_entra_con_su_clave_facil(demo):
    for usuario, clave in pipeline.CLAVES_DEMO.items():
        r = demo.post("/api/login", json={"username": usuario, "password": clave}, headers=H)
        assert r.status_code == 200 and r.json()["debe_cambiar"] is False, usuario
        r = demo.post("/api/cambiar-clave", json={"actual": clave, "nueva": "Otra-Clave-Larga-9"}, headers=H)
        assert r.status_code == 403  # nadie deja afuera a los demás
    assert pipeline.restore_demo_passwords() == 0  # ya estaban bien


def test_el_administrador_no_tiene_clave_facil(demo):
    assert "admin1" not in pipeline.CLAVES_DEMO
    for clave in {"admindemo2026", *pipeline.CLAVES_DEMO.values()}:  # 4 intentos: no llega a bloquearse
        assert demo.post("/api/login", json={"username": "admin1", "password": clave}, headers=H).status_code == 401
    with db.session() as s:
        u = s.scalar(select(db.User).where(db.User.username == "admin1"))
        u.failed_logins, u.locked_until = 0, None
        s.commit()


def test_una_cuenta_demo_bloqueada_se_recupera_al_arrancar(demo):
    for _ in range(5):
        demo.post("/api/login", json={"username": "docente1", "password": "mala"}, headers=H)
    ok = {"username": "docente1", "password": pipeline.CLAVES_DEMO["docente1"]}
    assert demo.post("/api/login", json=ok, headers=H).status_code == 423
    pipeline.restore_demo_passwords()
    assert demo.post("/api/login", json=ok, headers=H).status_code == 200


def test_no_queda_la_universidad_inventada():
    for f in WEB.rglob("*"):
        if f.suffix in {".py", ".html", ".js", ".css", ".svg", ".md"}:
            assert "tawantin" not in f.read_text(encoding="utf-8").lower(), f
