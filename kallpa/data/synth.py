"""Datos SIMULADOS de la Universidad Autónoma del Perú (no son datos reales).

Cada fila es una persona ficticia con ID seudónimo (UA-00001). No hay nombres ni DNI.
La foto se toma en la semana 8 de 16 del ciclo actual.

Mecanismo (oculto para los modelos, visible solo para la evaluación):
- Causas del riesgo: problema económico, problema académico, desconexión (sentirse fuera),
  deuda pequeña que bloquea la matrícula y trámites pendientes.
- La costumbre de pago NO es riesgo: quien siempre paga a fin de ciclo tiene deuda a mitad de ciclo
  y aun así termina sus estudios.
- Cada apoyo funciona para ciertas causas (microayuda, recordatorio, mentoría, bienvenida).
- El histórico incluye un piloto aleatorio de apoyos, como hizo Georgia State, para aprender qué
  apoyo ayuda a quién (uplift).
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd

from kallpa.config import ARTIFACTS

SEED = 2026
DATA_DIR = ARTIFACTS / "data"

CARRERAS = [
    "Ingeniería de Sistemas", "Ingeniería Industrial", "Administración", "Contabilidad",
    "Derecho", "Psicología", "Enfermería", "Arquitectura",
]
SUPPORTS = ["ninguno", "microayuda", "recordatorio", "mentoria", "bienvenida"]
CUOTA = 500.0  # cuatro cuotas de S/ 500 por ciclo (vencen días 15, 45, 75 y 105)

# Efecto de cada apoyo sobre el logit de abandono, según la causa (negativo = ayuda).
EFFECTS = {
    "microayuda": {"shock_economico": -1.3, "bloqueo_deuda": -1.8},
    "recordatorio": {"tramite_pendiente": -0.9, "bloqueo_deuda": -0.4, "_base": -0.05},
    "mentoria": {"shock_academico": -1.1, "desconexion": -0.6, "_base": -0.1},
    "bienvenida": {"desconexion_cachimbo": -1.0, "cachimbo": -0.15},
}


def _sigmoid(z):
    return 1.0 / (1.0 + np.exp(-z))


def _logit_abandono(df: pd.DataFrame, rng) -> np.ndarray:
    return (
        -3.2
        + 2.1 * df["_shock_economico"]
        + 1.9 * df["_shock_academico"]
        + 1.9 * df["_desconexion"]
        + 2.5 * df["_bloqueo_deuda"]
        + 0.8 * df["_tramite_pendiente"]
        - 0.35 * df["_habilidad"]
        + 0.25 * df["trabaja"]
        + rng.normal(0, 0.35, len(df))
    )


def _support_effect(df: pd.DataFrame, support: str) -> np.ndarray:
    if support == "ninguno":
        return np.zeros(len(df))
    eff = EFFECTS[support]
    out = np.full(len(df), eff.get("_base", 0.0))
    cachimbo = (df["ciclo_actual"] <= 2).to_numpy()
    if support == "bienvenida":
        out = np.where(cachimbo, eff["cachimbo"], 0.0)
        out = out + np.where(cachimbo & (df["_desconexion"] == 1), eff["desconexion_cachimbo"], 0.0)
        return out
    for cause, val in eff.items():
        if cause.startswith("_"):
            continue
        out = out + np.where(df[f"_{cause}"] == 1, val, 0.0)
    return out


def _population(n: int, rng, id_start: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    ids = [f"UA-{i:05d}" for i in range(id_start, id_start + n)]
    turno = rng.choice(["mañana", "noche"], n, p=[0.62, 0.38])
    trabaja = (rng.random(n) < np.where(turno == "noche", 0.8, 0.25)).astype(int)
    primera_gen = (rng.random(n) < 0.45).astype(int)
    ciclo = rng.integers(1, 11, n)
    habilidad = rng.normal(0, 1, n)
    compromiso = rng.normal(0, 1, n)
    fragilidad = rng.normal(0, 1, n)
    habito = rng.choice(["puntual", "fin_de_ciclo", "irregular"], n, p=[0.5, 0.3, 0.2])

    df = pd.DataFrame({
        "estudiante_id": ids, "carrera": rng.choice(CARRERAS, n), "turno": turno,
        "trabaja": trabaja, "primera_generacion": primera_gen, "ciclo_actual": ciclo,
        "_habilidad": habilidad, "_compromiso": compromiso, "_habito_pago": habito,
    })

    # Nivel propio de cada alumno (su costumbre). Quien trabaja suele tener menos asistencia y
    # menos conexión al aula virtual, sin que eso signifique riesgo.
    asis_base = np.clip(88 + 5 * compromiso - 7 * trabaja + rng.normal(0, 3, n), 45, 100)
    lms_base = np.clip(6 + 2 * compromiso - 1.8 * trabaja + rng.normal(0, 0.8, n), 0.5, 15)
    ent_base = np.clip(86 + 7 * compromiso + rng.normal(0, 4, n), 30, 100)
    prom_base = np.clip(13.2 + 1.9 * habilidad + rng.normal(0, 0.6, n), 6, 19.5)
    pago_base = np.select(
        [habito == "puntual", habito == "fin_de_ciclo"],
        [rng.normal(12, 4, n), rng.normal(108, 5, n)],
        rng.normal(60, 22, n),
    ).clip(1, 120)

    # Historial de ciclos anteriores (máximo 4) para calcular la línea base personal.
    rows = []
    for i in range(n):
        for k in range(max(0, ciclo[i] - 5), ciclo[i] - 1):
            rows.append((
                ids[i], k + 1,
                float(np.clip(asis_base[i] + rng.normal(0, 3.5), 0, 100)),
                float(np.clip(lms_base[i] + rng.normal(0, 0.9), 0, 20)),
                float(np.clip(ent_base[i] + rng.normal(0, 5), 0, 100)),
                float(np.clip(prom_base[i] + rng.normal(0, 0.8), 0, 20)),
                float(np.clip(pago_base[i] + rng.normal(0, 6), 1, 125)),
            ))
    hist = pd.DataFrame(rows, columns=[
        "estudiante_id", "ciclo", "asistencia", "lms_semanal", "entregas_pct", "promedio", "dia_pago",
    ]).round(2)

    # Causas ocultas del ciclo actual.
    cachimbo = ciclo <= 2
    avanzado = ciclo >= 7
    shock_econ = (rng.random(n) < _sigmoid(-2.4 + 0.8 * fragilidad + 0.3 * trabaja)).astype(int)
    shock_acad = (rng.random(n) < _sigmoid(-2.2 - 0.5 * habilidad)).astype(int)
    descon = (rng.random(n) < np.where(cachimbo, 0.12 + 0.10 * primera_gen, 0.05)).astype(int)
    bloqueo = (avanzado & (rng.random(n) < 0.07)).astype(int)
    tramite = (rng.random(n) < 0.18).astype(int)
    df["_shock_economico"], df["_shock_academico"] = shock_econ, shock_acad
    df["_desconexion"], df["_bloqueo_deuda"], df["_tramite_pendiente"] = descon, bloqueo, tramite

    # Valores observados a la semana 8.
    df["asistencia"] = np.clip(
        asis_base - 15 * shock_acad - 10 * descon - 5 * shock_econ + rng.normal(0, 3.5, n), 0, 100)
    df["lms_semanal"] = np.clip(
        lms_base - 1.0 * shock_acad - 3.2 * descon - 1.0 * shock_econ + rng.normal(0, 0.8, n), 0, 20)
    df["entregas_pct"] = np.clip(
        ent_base - 24 * shock_acad - 12 * descon - 4 * shock_econ + rng.normal(0, 5, n), 0, 100)
    df["promedio_parcial"] = np.clip(
        prom_base - 2.6 * shock_acad - 1.0 * descon + rng.normal(0, 0.9, n), 0, 20)
    df["cursos_en_riesgo"] = np.clip(
        np.round((11.5 - df["promedio_parcial"]) / 1.2 + rng.normal(0, 0.7, n)), 0, 5).astype(int)

    # Pagos: a la semana 8 (día 56) han vencido 2 cuotas.
    vencidas = np.select(
        [habito == "puntual", habito == "fin_de_ciclo"],
        [np.zeros(n), np.full(n, 2.0)],
        rng.integers(0, 3, n).astype(float),
    )
    vencidas = np.where(shock_econ == 1, np.maximum(vencidas, rng.integers(1, 3, n)), vencidas)
    df["cuotas_vencidas"] = vencidas.astype(int)
    df["deuda_actual"] = df["cuotas_vencidas"] * CUOTA
    deuda_ant = np.where(bloqueo == 1, rng.choice([150, 250, 350, 480], n), 0.0)
    deuda_ant = np.where((bloqueo == 0) & (rng.random(n) < 0.02), rng.choice([100, 200], n), deuda_ant)
    df["deuda_ciclo_anterior"] = deuda_ant
    df["tramite_pendiente"] = np.where(tramite == 1, 1, (rng.random(n) < 0.04).astype(int))
    df["creditos_aprobados"] = np.clip(
        (ciclo - 1) * 20 * np.clip(0.88 + 0.05 * habilidad, 0.6, 1) + rng.normal(0, 4, n), 0, 200
    ).round().astype(int)
    df["creditos_carrera"] = 200
    num = ["asistencia", "lms_semanal", "entregas_pct", "promedio_parcial"]
    df[num] = df[num].round(2)
    return df, hist


def generate(n_hist: int = 12000, n_activos: int = 1500, seed: int = SEED, save: bool = True) -> dict:
    rng = np.random.default_rng(seed)
    hist_df, hist_cycles_h = _population(n_hist, rng, 1)
    act_df, hist_cycles_a = _population(n_activos, rng, n_hist + 1)

    # Piloto aleatorio en el histórico: a cada alumno se le asignó al azar un apoyo (o ninguno).
    hist_df["apoyo_piloto"] = rng.choice(SUPPORTS, n_hist, p=[0.4, 0.15, 0.15, 0.15, 0.15])
    base_logit = _logit_abandono(hist_df, rng)
    hist_df["_p_sin_apoyo"] = _sigmoid(base_logit)
    for s in SUPPORTS[1:]:
        hist_df[f"_p_con_{s}"] = _sigmoid(base_logit + _support_effect(hist_df, s))
    eff = np.zeros(n_hist)
    for s in SUPPORTS[1:]:
        mask = (hist_df["apoyo_piloto"] == s).to_numpy()
        eff[mask] = _support_effect(hist_df[mask], s)
    hist_df["abandono"] = rng.binomial(1, _sigmoid(base_logit + eff))

    # Verdad oculta de los activos (solo para evaluar; la app nunca la lee).
    act_logit = _logit_abandono(act_df, rng)
    act_df["_p_sin_apoyo"] = _sigmoid(act_logit)
    for s in SUPPORTS[1:]:
        act_df[f"_p_con_{s}"] = _sigmoid(act_logit + _support_effect(act_df, s))

    out = {
        "historico": hist_df, "activos": act_df,
        "historial_ciclos": pd.concat([hist_cycles_h, hist_cycles_a], ignore_index=True),
    }
    if save:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        for name, frame in out.items():
            frame.to_csv(DATA_DIR / f"{name}.csv", index=False)
        hidden = [c for c in act_df.columns if c.startswith("_")]
        act_df.drop(columns=hidden).to_csv(DATA_DIR / "activos_publico.csv", index=False)
        card = {
            "institucion": "Universidad Autónoma del Perú (DATOS SIMULADOS)",
            "semilla": seed, "historico": n_hist, "activos": n_activos,
            "momento": "semana 8 de 16 del ciclo",
            "etiqueta": "abandono = no se matricula el ciclo siguiente",
            "tasa_abandono_historico": round(float(hist_df["abandono"].mean()), 4),
            "uso": "Solo demostración académica. No usar para decisiones sobre personas reales.",
        }
        (DATA_DIR / "ficha_datos.json").write_text(json.dumps(card, ensure_ascii=False, indent=2), "utf-8")
    return out


if __name__ == "__main__":
    d = generate()
    h = d["historico"]
    print("abandono histórico:", round(h["abandono"].mean(), 3))
    print(h.groupby("_habito_pago")["abandono"].mean().round(3))
    print(h.groupby("apoyo_piloto")["abandono"].mean().round(3))
