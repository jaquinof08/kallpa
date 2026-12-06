"""Línea base personal: compara a cada alumno con SU propia costumbre, no con una regla general."""
from __future__ import annotations

import numpy as np
import pandas as pd

BASE_COLS = {
    "asistencia": ("asistencia", 4.0),
    "lms_semanal": ("lms_semanal", 1.0),
    "entregas_pct": ("entregas_pct", 6.0),
    "promedio": ("promedio_parcial", 1.0),
}

MODEL_FEATURES = [
    "ciclo_actual", "avance_pct", "sin_historial",
    "asistencia", "lms_semanal", "entregas_pct", "promedio_parcial", "cursos_en_riesgo",
    "d_asistencia", "d_lms", "d_entregas", "d_promedio",
    "cuotas_fuera_de_costumbre", "bloquea_matricula", "deuda_ciclo_anterior", "tramite_pendiente",
]
# A propósito NO se usan: turno, trabaja, primera_generacion (se usan solo para medir equidad)
# ni la deuda "cruda": la deuda solo cuenta si se sale de la costumbre de pago del alumno.


def personal_baseline(historial: pd.DataFrame) -> pd.DataFrame:
    agg = historial.groupby("estudiante_id").agg(
        n_ciclos_hist=("ciclo", "count"),
        **{f"base_{k}": (k, "mean") for k in BASE_COLS},
        **{f"sd_{k}": (k, "std") for k in BASE_COLS},
        base_dia_pago=("dia_pago", "mean"),
    )
    return agg.reset_index()


def habito_pago(dia_pago_base: pd.Series) -> pd.Series:
    return pd.Series(
        np.select([dia_pago_base <= 30, dia_pago_base >= 80], ["puntual", "fin_de_ciclo"], "irregular"),
        index=dia_pago_base.index,
    )


def cuotas_esperadas(dia_pago_base: pd.Series) -> pd.Series:
    """Cuotas que normalmente tendría vencidas a la semana 8 (día 56) según su costumbre."""
    return pd.Series(np.select([dia_pago_base >= 50, dia_pago_base >= 20], [2, 1], 0), index=dia_pago_base.index)


def build_features(snapshot: pd.DataFrame, historial: pd.DataFrame) -> pd.DataFrame:
    df = snapshot.merge(personal_baseline(historial), on="estudiante_id", how="left")
    df["sin_historial"] = df["n_ciclos_hist"].isna().astype(int)
    df["n_ciclos_hist"] = df["n_ciclos_hist"].fillna(0)

    # Cachimbos sin historial: se compara con el promedio de su carrera y turno.
    cohort = df[df["sin_historial"] == 0].groupby(["carrera", "turno"])
    for k in BASE_COLS:
        df[f"base_{k}"] = df[f"base_{k}"].fillna(cohort[f"base_{k}"].transform("mean"))
        df[f"base_{k}"] = df[f"base_{k}"].fillna(df[f"base_{k}"].mean())
    df["base_dia_pago"] = df["base_dia_pago"].fillna(60.0)

    for key, (current, min_sd) in BASE_COLS.items():
        sd = df[f"sd_{key}"].fillna(min_sd * 1.5).clip(lower=min_sd)
        short = {"asistencia": "d_asistencia", "lms_semanal": "d_lms", "entregas_pct": "d_entregas",
                 "promedio": "d_promedio"}[key]
        df[short] = ((df[current] - df[f"base_{key}"]) / sd).round(3)

    df["habito_pago"] = habito_pago(df["base_dia_pago"])
    df.loc[df["sin_historial"] == 1, "habito_pago"] = "sin_historial"
    esperadas = cuotas_esperadas(df["base_dia_pago"])
    esperadas[df["sin_historial"] == 1] = 1
    df["cuotas_esperadas"] = esperadas
    df["cuotas_fuera_de_costumbre"] = (df["cuotas_vencidas"] - esperadas).clip(lower=0)
    df["bloquea_matricula"] = (df["deuda_ciclo_anterior"] > 0).astype(int)
    df["avance_pct"] = (df["creditos_aprobados"] / df["creditos_carrera"]).round(3)
    return df


def explain(row: pd.Series) -> tuple[list[str], list[str]]:
    """Motivos legibles para el consejero. Devuelve (motivos de riesgo, aclaraciones)."""
    reasons: list[str] = []
    notes: list[str] = []
    if row["d_asistencia"] <= -2:
        reasons.append(f"Su asistencia bajó a {row['asistencia']:.0f} % (lo normal en él/ella es "
                       f"{row['base_asistencia']:.0f} %).")
    if row["d_lms"] <= -2:
        reasons.append(f"Entra al aula virtual mucho menos que antes ({row['lms_semanal']:.1f} vs. "
                       f"{row['base_lms_semanal']:.1f} veces por semana).")
    if row["d_entregas"] <= -2:
        reasons.append(f"Entrega menos trabajos que de costumbre ({row['entregas_pct']:.0f} % vs. "
                       f"{row['base_entregas_pct']:.0f} %).")
    if row["d_promedio"] <= -2 or row["cursos_en_riesgo"] >= 2:
        reasons.append(f"Sus notas bajaron (promedio parcial {row['promedio_parcial']:.1f}; "
                       f"{int(row['cursos_en_riesgo'])} curso(s) en riesgo).")
    if row["bloquea_matricula"]:
        extra = ", aunque su rendimiento es bueno" if row["promedio_parcial"] >= 11 else ""
        reasons.append(f"Tiene S/ {row['deuda_ciclo_anterior']:.0f} del ciclo anterior que le bloquearía la "
                       f"matrícula{extra}.")
    if row["cuotas_fuera_de_costumbre"] >= 1:
        reasons.append("Tiene cuotas vencidas y es su primer ciclo (aún sin costumbre de pago)." if row["sin_historial"]
                       else "Tiene cuotas vencidas fuera de su costumbre de pago (posible problema económico).")
    if row["tramite_pendiente"]:
        reasons.append("Tiene un trámite pendiente (pre-matrícula o documentos).")
    if row["cuotas_vencidas"] > 0 and row["cuotas_fuera_de_costumbre"] == 0:
        notes.append(f"Su deuda actual (S/ {row['deuda_actual']:.0f}) es normal para su costumbre de pago "
                     f"({str(row['habito_pago']).replace('_', ' ')}): NO cuenta como riesgo.")
    if row["sin_historial"]:
        notes.append("Es su primer ciclo: se compara con el promedio de su carrera y turno.")
    return reasons, notes
