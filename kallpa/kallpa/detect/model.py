"""Módulo 1 — Detectar bien: modelo de riesgo calibrado sobre la línea base personal."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import brier_score_loss, roc_auc_score

from kallpa import artifacts_io
from kallpa.detect.features import MODEL_FEATURES, explain

SUPPORT_COLS = ["ap_microayuda", "ap_recordatorio", "ap_mentoria", "ap_bienvenida"]
RISK_FEATURES = MODEL_FEATURES + SUPPORT_COLS
ALERT_THRESHOLD = 0.25


def _with_support(df: pd.DataFrame, support_col: str | None = "apoyo_piloto") -> pd.DataFrame:
    x = df[MODEL_FEATURES].copy()
    for col in SUPPORT_COLS:
        name = col.removeprefix("ap_")
        x[col] = (df[support_col] == name).astype(int) if support_col and support_col in df else 0
    return x


def train_risk(train: pd.DataFrame, seed: int = 7) -> CalibratedClassifierCV:
    base = HistGradientBoostingClassifier(
        max_depth=4, learning_rate=0.06, max_iter=250, l2_regularization=1.0,
        min_samples_leaf=40, random_state=seed,
    )
    model = CalibratedClassifierCV(base, method="isotonic", cv=5)
    model.fit(_with_support(train), train["abandono"])
    return model


def predict_risk(model, df: pd.DataFrame) -> np.ndarray:
    """Riesgo si NO se hace nada (todos los apoyos en 0)."""
    return model.predict_proba(_with_support(df, support_col=None))[:, 1]


def alerts(df: pd.DataFrame, prob: np.ndarray, threshold: float = ALERT_THRESHOLD) -> pd.DataFrame:
    """Política de alerta de KALLPA: riesgo alto Y al menos un motivo real (no la deuda habitual)."""
    out = df.copy()
    out["riesgo"] = np.round(prob, 4)
    motivos, notas = zip(*(explain(r) for _, r in out.iterrows()), strict=True) if len(out) else ((), ())
    out["motivos"] = list(motivos)
    out["aclaraciones"] = list(notas)
    out["alerta"] = (out["riesgo"] >= threshold) & (out["motivos"].str.len() > 0)
    return out


def evaluate_scores(y: np.ndarray, p: np.ndarray) -> dict:
    return {"auc": round(float(roc_auc_score(y, p)), 4), "brier": round(float(brier_score_loss(y, p)), 4),
            "ece": round(expected_calibration_error(y, p), 4)}


def expected_calibration_error(y: np.ndarray, p: np.ndarray, bins: int = 10) -> float:
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges) - 1, 0, bins - 1)
    ece = 0.0
    for b in range(bins):
        m = idx == b
        if m.any():
            ece += m.mean() * abs(y[m].mean() - p[m].mean())
    return float(ece)


def save(model) -> None:
    artifacts_io.save({"model": model, "features": RISK_FEATURES, "threshold": ALERT_THRESHOLD}, "riesgo")


def load():
    return artifacts_io.load("riesgo")
