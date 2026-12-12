"""Validación con datos públicos reales (no simulados).

UCI 697 · «Predict Students' Dropout and Academic Success» (Realinho et al., 2022, Data 7(11):146),
4 424 alumnos de una universidad pública de Portugal, licencia CC BY 4.0.

Pregunta que responde: ¿la idea central de KALLPA se sostiene con alumnos reales?
  1. La deuda sola es una mala alarma (muchos deudores igual se gradúan).
  2. El rendimiento y su cambio respecto al propio alumno (1.er → 2.º semestre) avisan mejor.
  3. El modelo no castiga a un turno (diurno/nocturno) más que al otro.

Todo se mide fuera de muestra (validación cruzada estratificada de 5 partes). El archivo de salida solo
tiene números agregados: ninguna fila de alumno sale de aquí.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from kallpa.config import REPORTS, ROOT
from kallpa.detect.model import evaluate_scores

DATA_DIR = ROOT / "datos" / "uci_697"
CANDIDATES = ["data.csv", "dataset.csv"]          # data.csv = descarga oficial; dataset.csv = copia CC BY 4.0
FUENTE = {
    "nombre": "UCI 697 · Predict Students' Dropout and Academic Success",
    "autores": "Realinho, Machado, Baptista y Martins (2022), Data 7(11):146",
    "doi": "10.24432/C5MC89",
    "licencia": "CC BY 4.0",
    "url": "https://archive.ics.uci.edu/dataset/697",
}
# Variables que KALLPA NO usa para decidir (equidad): sexo, nacionalidad, estado civil, ocupación de los padres.
EXCLUIDAS = ["Gender", "Nacionality", "Nationality", "Marital status", "Mother's occupation", "Father's occupation",
             "Mother's qualification", "Father's qualification", "International"]


def find_dataset(base: Path = DATA_DIR) -> Path | None:
    for name in CANDIDATES:
        if (base / name).is_file():
            return base / name
    return None


def load(path: Path) -> pd.DataFrame:
    """Lee la versión oficial (separada por ';') o la copia (separada por ','). Limpia tabs y espacios."""
    head = path.read_text("utf-8-sig", errors="replace")[:2000]
    sep = ";" if head.count(";") > head.count(",") else ","
    df = pd.read_csv(path, sep=sep, encoding="utf-8-sig")
    df.columns = [" ".join(str(c).replace("\t", " ").split()) for c in df.columns]
    if "Target" not in df.columns:
        raise ValueError("El archivo no tiene la columna Target: ¿es el dataset UCI 697?")
    return df


def _col(df: pd.DataFrame, *names: str) -> pd.Series:
    for n in names:
        if n in df.columns:
            return df[n]
    raise KeyError(names[0])


def build(df: pd.DataFrame) -> tuple[pd.DataFrame, np.ndarray, pd.DataFrame]:
    """Devuelve (rasgos, y, contexto). Excluye a los que siguen matriculados: aún no se sabe su final."""
    df = df[df["Target"].isin(["Dropout", "Graduate"])].reset_index(drop=True)
    y = (df["Target"] == "Dropout").to_numpy().astype(int)

    def sem(k: str, s: str) -> pd.Series:
        return _col(df, f"Curricular units {s} sem ({k})").astype(float)

    f = pd.DataFrame(index=df.index)
    # Pagos (lo único que mira la regla tipo EduAgent)
    f["deudor"] = _col(df, "Debtor")
    f["pension_al_dia"] = _col(df, "Tuition fees up to date")
    f["becado"] = _col(df, "Scholarship holder")
    # Rendimiento
    for s, tag in [("1st", "s1"), ("2nd", "s2")]:
        inscritos = sem("enrolled", s)
        f[f"inscritos_{tag}"] = inscritos
        f[f"aprobados_{tag}"] = sem("approved", s)
        f[f"tasa_aprob_{tag}"] = np.where(inscritos > 0, sem("approved", s) / inscritos.replace(0, np.nan), np.nan)
        f[f"nota_{tag}"] = sem("grade", s).replace(0, np.nan)        # 0 = sin nota, no "nota cero"
        f[f"sin_evaluar_{tag}"] = sem("without evaluations", s)
        f[f"evaluaciones_{tag}"] = sem("evaluations", s)
    # Línea base personal: cada alumno comparado con su propio primer semestre
    f["cambio_tasa_aprob"] = f["tasa_aprob_s2"] - f["tasa_aprob_s1"]
    f["cambio_nota"] = f["nota_s2"] - f["nota_s1"]
    f["cambio_evaluaciones"] = f["evaluaciones_s2"] - f["evaluaciones_s1"]
    f["edad_ingreso"] = _col(df, "Age at enrollment")
    f["desplazado"] = _col(df, "Displaced")
    ctx = pd.DataFrame({
        "turno": np.where(_col(df, "Daytime/evening attendance").to_numpy() == 1, "diurno", "nocturno"),
        "deudor": f["deudor"].to_numpy(), "al_dia": f["pension_al_dia"].to_numpy(),
    })
    return f, y, ctx


PAGOS = ["deudor", "pension_al_dia", "becado"]
PRIMER_SEM = PAGOS + ["inscritos_s1", "aprobados_s1", "tasa_aprob_s1", "nota_s1", "sin_evaluar_s1", "evaluaciones_s1",
                      "edad_ingreso", "desplazado"]


def _oof(x: pd.DataFrame, y: np.ndarray, seed: int = 7) -> np.ndarray:
    base = HistGradientBoostingClassifier(max_depth=4, learning_rate=0.06, max_iter=250, l2_regularization=1.0,
                                          min_samples_leaf=40, random_state=seed)
    model = CalibratedClassifierCV(base, method="isotonic", cv=5)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
    return cross_val_predict(model, x, y, cv=cv, method="predict_proba")[:, 1]


def _rate(m: np.ndarray) -> float | None:
    return round(float(m.mean()), 4) if m.size else None


def _metrics(name: str, alert: np.ndarray, y: np.ndarray, ctx: pd.DataFrame, score: np.ndarray | None = None) -> dict:
    yb = y.astype(bool)
    neg = ~yb
    deuda = (ctx["deudor"].to_numpy() == 1) | (ctx["al_dia"].to_numpy() == 0)
    fpr = {t: _rate(alert[(ctx["turno"] == t).to_numpy() & neg]) for t in ["diurno", "nocturno"]}
    out = {
        "sistema": name, "alertas": int(alert.sum()), "precision": _rate(yb[alert]), "recall": _rate(alert[yb]),
        # La métrica clave: alumnos con deuda que IGUAL se graduaron y recibieron una alarma
        "falsa_alarma_deudor_que_se_graduo": _rate(alert[deuda & neg]),
        "fpr_por_turno": fpr,
        "brecha_fpr_turno": round(abs((fpr["nocturno"] or 0) - (fpr["diurno"] or 0)), 4),
    }
    if score is not None:
        out.update(evaluate_scores(y, score))
    return out


def _top_k(score: np.ndarray, k: int) -> np.ndarray:
    a = np.zeros(len(score), dtype=bool)
    a[np.argsort(-score)[:k]] = True
    return a


def _reason(x: pd.DataFrame) -> np.ndarray:
    """Motivo académico real (la deuda nunca cuenta como motivo): aprueba menos de la mitad, bajó respecto a sí
    mismo, rinde menos evaluaciones o tiene cursos sin evaluar."""
    t1, t2 = x["tasa_aprob_s1"].fillna(0), x["tasa_aprob_s2"].fillna(0)
    return ((t2 < 0.5) | (t1 < 0.5) | (x["cambio_tasa_aprob"].fillna(0) <= -0.2) | (x["cambio_nota"].fillna(0) <= -1.5)
            | (x["sin_evaluar_s1"] + x["sin_evaluar_s2"] > 0) | (x["inscritos_s2"] == 0)).to_numpy()


def evaluate(path: Path | None = None, threshold: float = 0.5) -> dict:
    path = path or find_dataset()
    if path is None:
        return {"disponible": False, "como_obtener": "Descarga UCI 697 en datos/uci_697/data.csv", "fuente": FUENTE}
    raw = load(path)
    x, y, ctx = build(raw)
    deuda_alert = ((ctx["deudor"] == 1) | (ctx["al_dia"] == 0)).to_numpy()
    k = int(deuda_alert.sum())                                  # mismo número de alarmas para comparar justo

    p_pagos = _oof(x[PAGOS], y)
    p_temprano = _oof(x[PRIMER_SEM], y)
    p_kallpa = _oof(x, y)
    reason = _reason(x)
    kallpa_alert = (p_kallpa >= threshold) & reason

    sistemas = [
        _metrics("Regla de deuda (tipo EduAgent)", deuda_alert, y, ctx),
        _metrics("Modelo solo con pagos", _top_k(p_pagos, k), y, ctx, p_pagos),
        _metrics("KALLPA temprano (1.er semestre)", _top_k(p_temprano, k), y, ctx, p_temprano),
        _metrics("KALLPA (rendimiento + cambio personal)", _top_k(p_kallpa, k), y, ctx, p_kallpa),
    ]
    deudores = deuda_alert
    return {
        "disponible": True,
        "fuente": {**FUENTE, "archivo": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()[:16]},
        "alumnos": int(len(y)), "excluidos_aun_matriculados": int(len(raw) - len(y)),
        "tasa_abandono": round(float(y.mean()), 4),
        "deudores_que_se_graduaron_pct": _rate(~y[deudores].astype(bool)),
        "alarmas_por_sistema": k,
        "nota_comparacion": f"Todos los sistemas con el mismo número de alarmas ({k}) que la regla de deuda.",
        "sistemas": sistemas,
        "kallpa_politica": {**_metrics(f"KALLPA con su política (riesgo ≥ {threshold} y motivo académico)",
                                       kallpa_alert, y, ctx), "umbral": threshold},
        "variables_excluidas_por_equidad": [c for c in EXCLUIDAS if c in raw.columns],
        "titular": "KALLPA temprano (1.er semestre)",
        "advertencia": ("El modelo con 2.º semestre ve datos de quien ya se fue (0 cursos inscritos), así que su número "
                        "es optimista. El aviso honesto es el temprano: solo con lo que se sabe al cerrar el 1.er semestre."),
        "validacion": "Validación cruzada estratificada de 5 partes, predicciones fuera de muestra, calibración isotónica.",
    }


def run() -> dict:
    report = evaluate()
    REPORTS.mkdir(parents=True, exist_ok=True)
    (REPORTS / "datos_reales.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), "utf-8")
    return report


def to_markdown(r: dict) -> str:
    if not r.get("disponible"):
        return "Datos reales: no hay archivo en datos/uci_697/."
    pct = lambda v: "—" if v is None else f"{100 * v:.1f} %"  # noqa: E731
    lines = [f"## Validación con datos reales · {r['fuente']['nombre']}",
             f"{r['alumnos']} alumnos · abandono {pct(r['tasa_abandono'])} · "
             f"{pct(r['deudores_que_se_graduaron_pct'])} de los deudores se graduó igual.", "",
             "| Sistema | Precisión | Recall | AUC | Falsa alarma a deudor que se graduó | Brecha turno |",
             "|---|---|---|---|---|---|"]
    for s in r["sistemas"] + [r["kallpa_politica"]]:
        lines.append(f"| {s['sistema']} | {pct(s['precision'])} | {pct(s['recall'])} | {s.get('auc', '—')} | "
                     f"{pct(s['falsa_alarma_deudor_que_se_graduo'])} | {pct(s['brecha_fpr_turno'])} |")
    return "\n".join(lines)
