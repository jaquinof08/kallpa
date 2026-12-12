"""Pruebas contra Postgres real (como Neon). Se omiten si no hay KALLPA_TEST_PG_URL.

En GitHub Actions se usa el Postgres que ya trae el servidor, con zona horaria America/Lima a propósito
para detectar errores de fechas que SQLite no muestra.
"""
import os
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select

PG_URL = os.getenv("KALLPA_TEST_PG_URL")
pytestmark = pytest.mark.skipif(not PG_URL, reason="sin KALLPA_TEST_PG_URL")


@pytest.fixture()
def pg(trained):
    from kallpa import db
    previo = (db._engine, db._Session)          # la base que usan las demás pruebas (SQLite)
    engine = db.init(PG_URL)
    db.Base.metadata.drop_all(engine)
    db.Base.metadata.create_all(engine)
    try:
        yield db
    finally:
        db.Base.metadata.drop_all(engine)
        engine.dispose()
        # Devolver la conexión anterior: si no, las pruebas siguientes quedan apuntando a un Postgres vacío.
        db._engine, db._Session = previo


def test_carga_inicial_en_postgres(pg):
    from kallpa import pipeline
    first = pipeline.seed_database()
    assert first["sembrado"] and first["estudiantes"] > 0
    assert pipeline.seed_database()["sembrado"] is False  # segunda vez no duplica
    with pg.session() as s:
        assert s.scalar(select(func.count()).select_from(pg.Case)) > 0
        assert s.scalar(select(pg.User).where(pg.User.username == "consejero1")) is not None


def test_fechas_en_postgres_vuelven_en_utc(pg):
    from kallpa.web.security import hash_password
    when = datetime.now(UTC) + timedelta(minutes=15)
    with pg.session() as s:
        s.add(pg.User(username="zona", role="admin", password_hash=hash_password("clave-larga-123"),
                      locked_until=when))
        s.commit()
    with pg.session() as s:
        u = s.scalar(select(pg.User).where(pg.User.username == "zona"))
        assert abs((pg.as_utc(u.locked_until) - when).total_seconds()) < 1
