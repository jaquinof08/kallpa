"""¿Qué apoyo ayuda a quién? Modelo de uplift (T-learner) entrenado con el piloto aleatorio."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier

from kallpa import artifacts_io
from kallpa.detect.features import MODEL_FEATURES
from kallpa.support.catalog import CATALOG

UPLIFT_FEATURES = MODEL_FEATURES + ["primera_generacion"]


def _clf(seed: int) -> HistGradientBoostingClassifier:
    return HistGradientBoostingClassifier(
        max_depth=3, learning_rate=0.05, max_iter=200, l2_regularization=2.0,
        min_samples_leaf=30, random_state=seed,
    )


def train_uplift(train: pd.DataFrame, seed: int = 11) -> dict:
    models = {}
    for i, s in enumerate(["ninguno", *CATALOG]):
        part = train[train["apoyo_piloto"] == s]
        models[s] = _clf(seed + i).fit(part[UPLIFT_FEATURES], part["abandono"])
    return models


SHRINK = 0.5  # peso de la estimación individual; el resto va al efecto promedio del apoyo (reduce ruido)


def predict_uplift(models: dict, df: pd.DataFrame, risk: np.ndarray | None = None) -> pd.DataFrame:
    """Reducción estimada de la probabilidad de abandono con cada apoyo (positivo = ayuda).

    Si se da el riesgo calibrado, el beneficio se expresa como la reducción RELATIVA estimada
    aplicada a ese riesgo: así nunca es mayor que el propio riesgo y es coherente con lo que ve el consejero.
    """
    x = df[UPLIFT_FEATURES]
    p0 = models["ninguno"].predict_proba(x)[:, 1]
    out = pd.DataFrame(index=df.index)
    for s in CATALOG:
        gain = p0 - models[s].predict_proba(x)[:, 1]
        if risk is not None:
            rel = np.clip(gain / np.maximum(p0, 0.02), -1.0, 1.0)
            rel = SHRINK * rel + (1 - SHRINK) * float(np.mean(rel))
            gain = np.asarray(risk) * rel
        out[f"uplift_{s}"] = np.round(gain, 4)
    return out


def save(models: dict) -> None:
    artifacts_io.save({"models": models, "features": UPLIFT_FEATURES}, "uplift")


def load() -> dict:
    return artifacts_io.load("uplift")["models"]
