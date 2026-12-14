import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.environ.update({
    "LLM_PROVIDER": "offline", "LLM_FALLBACKS": "offline", "KALLPA_ENV": "dev",
    "KALLPA_DEMO_PASSWORD": "Prueba-Segura-2026", "GROQ_API_KEY": "", "KALLPA_LOGIN_RATE": "1000",
    "KALLPA_CLAVES_DEMO": "0",
})


@pytest.fixture(scope="session")
def trained():
    from kallpa import pipeline
    from kallpa.config import ARTIFACTS
    if not (ARTIFACTS / "registro_modelos.json").is_file():
        pipeline.train()
    return True


@pytest.fixture(scope="session")
def client(trained, tmp_path_factory):
    db_path = tmp_path_factory.mktemp("db") / "test.db"
    os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"
    from fastapi.testclient import TestClient

    from kallpa import db
    db.init(os.environ["DATABASE_URL"])
    from kallpa.web.app import app
    with TestClient(app) as c:
        yield c


H = {"X-KALLPA": "1"}
PWD = "Prueba-Segura-2026"


def login(client, user):
    client.post("/api/logout", headers=H)
    r = client.post("/api/login", json={"username": user, "password": PWD}, headers=H)
    assert r.status_code == 200, r.text
    return r
