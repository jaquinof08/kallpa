"""Recordatorios personalizados: solo del trámite que de verdad le falta a cada alumno.

Lección de Georgia State: los avisos funcionan mejor cuando son sobre tareas concretas y urgentes,
vienen de alguien de confianza y no se mandan a quien ya cumplió.
Fechas y reglas de la Universidad Autónoma son SIMULADAS para la demo.
"""
from __future__ import annotations

import pandas as pd

FECHAS = {
    "pre_matricula": "viernes de la semana 12",
    "retiro_cursos": "domingo de la semana 10",
    "fraccionamiento": "viernes de la semana 11",
}


def pending_tasks(row: pd.Series) -> list[dict]:
    tasks: list[dict] = []
    if row.get("tramite_pendiente", 0):
        tasks.append({
            "tipo": "pre_matricula", "urgencia": "alta",
            "mensaje": "Te falta completar tu pre-matrícula. Si te ayudo con los pasos, es en 5 minutos. "
                       f"Vence el {FECHAS['pre_matricula']}.",
        })
    if row.get("bloquea_matricula", 0):
        tasks.append({
            "tipo": "deuda_bloqueo", "urgencia": "alta",
            "mensaje": f"Tienes S/ {row['deuda_ciclo_anterior']:.0f} pendientes del ciclo anterior que podrían "
                       "bloquear tu matrícula. Puedes pedir fraccionamiento o evaluación de microayuda en "
                       f"Bienestar antes del {FECHAS['fraccionamiento']}.",
        })
    if row.get("cuotas_fuera_de_costumbre", 0) >= 1:
        tasks.append({
            "tipo": "fraccionamiento", "urgencia": "media",
            "mensaje": ("Tienes cuotas pendientes. " if row.get("sin_historial", 0) else
                        "Notamos cuotas pendientes fuera de tu costumbre. ")
                       + "Si estás pasando un momento difícil, existe el fraccionamiento de pagos y te podemos "
                         "orientar sin compromiso.",
        })
    if row.get("cursos_en_riesgo", 0) >= 2:
        tasks.append({
            "tipo": "retiro_cursos", "urgencia": "media",
            "mensaje": "Tienes cursos difíciles este ciclo. Recuerda que puedes conversar con tu tutor y que "
                       f"el plazo para retirarte de un curso es hasta el {FECHAS['retiro_cursos']}.",
        })
    if row.get("ciclo_actual", 99) <= 2:
        tasks.append({
            "tipo": "bienvenida", "urgencia": "baja",
            "mensaje": "¿Ya viste las historias de alumnos de ciclos superiores? Muchos dudaron al inicio "
                       "si encajaban y les fue mejor con el tiempo. Toma menos de 30 minutos.",
        })
    return tasks
