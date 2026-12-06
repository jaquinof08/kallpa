"""Catálogo de apoyos basados en evidencia internacional (ver docs/RETENCION.md)."""
from __future__ import annotations

from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class Support:
    key: str
    nombre: str
    que_es: str
    referencia: str
    costo_soles: float  # costo promedio por alumno (supuesto de la simulación)


CATALOG: dict[str, Support] = {
    "microayuda": Support(
        "microayuda", "Microayuda o fraccionamiento",
        "Cubrir o fraccionar una deuda pequeña que bloquearía la matrícula de un alumno que va bien.",
        "Panther Retention Grants, Georgia State University (EE. UU.)", 450.0),
    "recordatorio": Support(
        "recordatorio", "Recordatorio personalizado",
        "Aviso por chat o Telegram solo del trámite que le falta (pre-matrícula, pago, plazo de retiro).",
        "Chatbot Pounce, Georgia State University (EE. UU.)", 1.0),
    "mentoria": Support(
        "mentoria", "Mentoría con metas semanales",
        "Un tutor o alumno de ciclos superiores lo acompaña con metas semanales y manejo del tiempo.",
        "InsideTrack, estudio de Stanford (Bettinger y Baker)", 120.0),
    "bienvenida": Support(
        "bienvenida", "Bienvenida y pertenencia",
        "Actividad corta con historias de alumnos mayores: dudar de si 'encajas' es normal y mejora.",
        "Intervención de pertenencia social, Stanford (Walton y colegas)", 5.0),
}


def eligible(row: pd.Series, support: str) -> bool:
    """Reglas de elegibilidad (la decisión final siempre la toma una persona)."""
    if support == "microayuda":
        # Como en Georgia State: alumnos que van bien académicamente y a quienes una deuda les frena.
        bloqueo = row["bloquea_matricula"] == 1 and row["avance_pct"] >= 0.5
        problema_nuevo = row["cuotas_fuera_de_costumbre"] >= 1 and row["promedio_parcial"] >= 11
        return bool((bloqueo or problema_nuevo) and row["promedio_parcial"] >= 10.5)
    if support == "bienvenida":
        return bool(row["ciclo_actual"] <= 2)
    return True


def microayuda_monto(row: pd.Series) -> float:
    if row["bloquea_matricula"]:
        return float(row["deuda_ciclo_anterior"])
    return float(min(500.0 * row["cuotas_fuera_de_costumbre"], 1000.0))
