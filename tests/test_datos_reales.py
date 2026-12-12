"""Validación con datos reales: lectura robusta, sin filas de alumnos en la salida y resultados guardados."""
import json

import numpy as np
import pandas as pd

from kallpa.eval import oulad, reales, socratico


def _uci_like(n=300, sep=";", seed=0):
    rng = np.random.default_rng(seed)
    cols = {"Marital status": 1, "Daytime/evening attendance\t": rng.integers(0, 2, n), "Debtor": rng.integers(0, 2, n),
            "Tuition fees up to date": rng.integers(0, 2, n), "Scholarship holder": rng.integers(0, 2, n),
            "Age at enrollment": rng.integers(18, 40, n), "Displaced": rng.integers(0, 2, n), "Gender": rng.integers(0, 2, n)}
    for s in ["1st", "2nd"]:
        enr = rng.integers(0, 8, n)
        cols |= {f"Curricular units {s} sem (enrolled)": enr, f"Curricular units {s} sem (approved)": rng.integers(0, 8, n) % (enr + 1),
                 f"Curricular units {s} sem (grade)": rng.uniform(0, 18, n), f"Curricular units {s} sem (evaluations)": rng.integers(0, 12, n),
                 f"Curricular units {s} sem (without evaluations)": rng.integers(0, 2, n)}
    cols["Target"] = rng.choice(["Dropout", "Graduate", "Enrolled"], n)
    return pd.DataFrame(cols)


def test_lee_version_oficial_y_copia(tmp_path):
    df = _uci_like()
    a, b = tmp_path / "data.csv", tmp_path / "otra.csv"
    df.to_csv(a, sep=";", index=False)
    df.to_csv(b, sep=",", index=False)
    for p in (a, b):
        x, y, ctx = reales.build(reales.load(p))
        assert "Daytime/evening attendance" in reales.load(p).columns      # se limpia el tab del nombre
        assert len(x) == (df["Target"] != "Enrolled").sum() and set(y) <= {0, 1}
        assert "Gender" not in x.columns                                    # equidad: el sexo no entra


def test_reporte_solo_agregados(tmp_path):
    p = tmp_path / "data.csv"
    _uci_like(400).to_csv(p, sep=";", index=False)
    r = reales.evaluate(p)
    assert r["disponible"] and r["alumnos"] > 0
    text = json.dumps(r)
    assert "id_student" not in text and len(text) < 6000                    # nada por alumno
    assert {s["sistema"] for s in r["sistemas"]} >= {"Regla de deuda (tipo EduAgent)"}


def test_resultados_guardados_para_render():
    """En Render no están los datos grandes: se usan los resultados agregados guardados en el repo."""
    for mod in (oulad, socratico):
        r = json.loads(mod.RESULT.read_text("utf-8"))
        assert r["disponible"] is True


def test_benchmark_quita_numeracion():
    assert socratico._code("1. def f(n):\n2.     return n\n") == "def f(n):\n    return n"
