"""Asignar apoyos con presupuesto limitado: el mayor beneficio por cada sol invertido.

Cada alumno recibe como máximo un apoyo principal (más un recordatorio si tiene un trámite pendiente). Todo queda como PROPUESTA: una persona aprueba.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from kallpa.support.catalog import CATALOG, eligible, microayuda_monto

MAIN_SUPPORTS = ["microayuda", "mentoria", "bienvenida"]


@dataclass
class Budget:
    soles: float = 25000.0
    cupos_mentoria: int = 60
    min_beneficio: float = 0.02  # no proponer apoyos con beneficio estimado < 2 puntos


def _cost(row: pd.Series, support: str) -> float:
    if support == "microayuda":
        return max(microayuda_monto(row), 50.0)
    return CATALOG[support].costo_soles


def _choose(cands: dict, lam: float, mentor_ban: set) -> dict:
    """Para cada alumno, el apoyo con mayor (beneficio − λ·costo), si es positivo."""
    plan = {}
    for idx, options in cands.items():
        best = None
        for s, gain, cost in options:
            if s == "mentoria" and idx in mentor_ban:
                continue
            value = gain - lam * cost
            if value > 0 and (best is None or value > best[3]):
                best = (s, gain, cost, value)
        if best:
            plan[idx] = best
    return plan


def allocate(df: pd.DataFrame, uplift: pd.DataFrame, budget: Budget | None = None,
             risk: np.ndarray | None = None) -> pd.DataFrame:
    """Reparto con presupuesto (relajación de Lagrange): λ es el "precio" de cada sol.

    Se busca el λ más bajo con el que el plan entra en el presupuesto; así cada alumno recibe el apoyo
    que más le conviene considerando el costo, y no solo el más barato.
    """
    budget = budget or Budget()
    # El recordatorio es casi gratis: va como COMPLEMENTO a quien tiene una tarea pendiente concreta.
    rec_mask = (df["tramite_pendiente"] == 1) | (df["bloquea_matricula"] == 1) | (df["cuotas_fuera_de_costumbre"] >= 1)
    rec_mask &= uplift["uplift_recordatorio"] >= budget.min_beneficio / 4
    rec_cost = float(rec_mask.sum()) * CATALOG["recordatorio"].costo_soles
    main_budget = Budget(budget.soles - rec_cost, budget.cupos_mentoria, budget.min_beneficio)
    cands: dict = {}
    for idx, row in df.iterrows():
        opts = []
        for s in MAIN_SUPPORTS:
            gain = float(uplift.at[idx, f"uplift_{s}"])
            if gain >= budget.min_beneficio and eligible(row, s):
                opts.append((s, gain, _cost(row, s)))
        if opts:
            cands[idx] = opts

    mentor_ban: set = set()
    lo, hi = 0.0, 1.0
    for _ in range(40):
        lam = (lo + hi) / 2
        plan = _choose(cands, lam, mentor_ban)
        spent = sum(v[2] for v in plan.values())
        if spent > main_budget.soles:
            lo = lam
        else:
            hi = lam
    plan = _choose(cands, hi, mentor_ban)
    # Cupos de mentoría: quedan los de mayor valor; el resto pasa a su siguiente mejor opción.
    mentors = sorted((v[3], i) for i, v in plan.items() if v[0] == "mentoria")
    if len(mentors) > main_budget.cupos_mentoria:
        mentor_ban = {i for _, i in mentors[: len(mentors) - main_budget.cupos_mentoria]}
        plan = _choose(cands, hi, mentor_ban)
    # Ajuste final por si el cambio de cupos movió el gasto: se quitan los de menor valor.
    spent = sum(v[2] for v in plan.values())
    for _, i in sorted((v[3], i) for i, v in plan.items()):
        if spent <= main_budget.soles:
            break
        spent -= plan.pop(i)[2]

    out = pd.DataFrame(index=df.index)
    main = [plan[i][0] if i in plan else "ninguno" for i in df.index]
    rec = rec_mask.reindex(df.index).fillna(False).to_numpy()
    out["apoyo_recomendado"] = [m if m != "ninguno" else ("recordatorio" if r else "ninguno") for m, r in zip(main, rec, strict=True)]
    out["con_recordatorio"] = [bool(r and m != "ninguno") for m, r in zip(main, rec, strict=True)]
    # Beneficio combinado aproximado: 1 − (1 − reducción principal)(1 − reducción del recordatorio)
    risk_proxy = np.maximum(np.asarray(risk) if risk is not None else uplift.max(axis=1).to_numpy(), 1e-6)
    gains = []
    for k, i in enumerate(df.index):
        g_main = plan[i][1] if i in plan else 0.0
        g_rec = float(uplift.at[i, "uplift_recordatorio"]) if rec[k] else 0.0
        gains.append(g_main + g_rec - g_main * g_rec / risk_proxy[k] if g_main and g_rec else g_main or g_rec)
    out["beneficio_estimado"] = np.round(gains, 4)
    out["costo_soles"] = [round((plan[i][2] if i in plan else 0.0) + (CATALOG["recordatorio"].costo_soles if r else 0.0), 2)
                          for i, r in zip(df.index, rec, strict=True)]
    out["explicacion"] = [_explain(main[k], bool(rec[k]), i in mentor_ban, main_budget.cupos_mentoria)
                          for k, i in enumerate(df.index)]
    out.attrs["gasto_total"] = round(spent + rec_cost, 2)
    return out


def _explain(main: str, rec: bool, waitlisted: bool, cupos: int) -> str:
    """Por qué se propone (o no) un apoyo, en lenguaje simple para el consejero."""
    if main != "ninguno":
        base = "Es el apoyo con mayor beneficio estimado por cada sol invertido para este alumno."
        if waitlisted:
            base = (f"Se beneficiaría más de mentoría, pero los {cupos} cupos están ocupados: se propone este "
                    "apoyo y queda en lista de espera de mentoría.")
        return base + (" Además recibe un recordatorio de su trámite pendiente." if rec else "")
    if waitlisted:
        return (f"Lista de espera de mentoría: los {cupos} cupos están ocupados."
                + (" Mientras tanto, recibe un recordatorio de su trámite pendiente." if rec else ""))
    if rec:
        return "Solo un recordatorio de su trámite pendiente: ningún otro apoyo muestra un beneficio claro."
    return "Ningún apoyo del catálogo muestra un beneficio claro para este caso: conviene una conversación personal."


def allocate_by_risk(df: pd.DataFrame, risk: np.ndarray, budget: Budget | None = None) -> pd.Series:
    """Práctica habitual, para comparar con el MISMO presupuesto: atender primero a los de mayor riesgo
    (mentoría mientras haya cupos; si no, microayuda si califica; si no, recordatorio)."""
    budget = budget or Budget()
    out = pd.Series("ninguno", index=df.index)
    spent, mentor = 0.0, 0
    for pos in np.argsort(-risk):
        idx = df.index[pos]
        row = df.loc[idx]
        if mentor < budget.cupos_mentoria:
            s = "mentoria"
        elif eligible(row, "microayuda"):
            s = "microayuda"
        else:
            s = "recordatorio"
        cost = _cost(row, s)
        if spent + cost > budget.soles:
            continue
        out[idx] = s
        spent += cost
        mentor += s == "mentoria"
    return out
