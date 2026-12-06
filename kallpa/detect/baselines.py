"""Sistemas de comparación: EduAgent original y una regla típica de deuda."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# Equivalentes de las 6 variables de EduAgent en nuestros datos.
EDU_FEATURES = ["promedio_parcial", "asistencia", "cursos_en_riesgo", "lms_semanal", "entregas_pct", "ciclo_actual"]


def train_eduagent(train: pd.DataFrame):
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, class_weight="balanced"))
    model.fit(train[EDU_FEATURES], train["abandono"])
    return model


def eduagent_scores(model, df: pd.DataFrame) -> np.ndarray:
    return model.predict_proba(df[EDU_FEATURES])[:, 1]


def eduagent_alerts(model, df: pd.DataFrame) -> np.ndarray:
    """Regla de EduAgent (app/agents.py: guard): asistencia < 70, promedio < 11 o probabilidad ≥ 0.5."""
    p = eduagent_scores(model, df)
    return ((df["asistencia"] < 70) | (df["promedio_parcial"] < 11) | (p >= 0.5)).to_numpy()


def debt_rule_alerts(df: pd.DataFrame) -> np.ndarray:
    """Regla típica de cobranza: cualquier cuota vencida = alumno en riesgo."""
    return (df["cuotas_vencidas"] >= 1).to_numpy()
