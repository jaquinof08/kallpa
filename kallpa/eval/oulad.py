"""Validación de la «línea base personal» con OULAD (Open University, Reino Unido; Kuzilek et al., 2017, CC BY 4.0).

Pregunta: para avisar a tiempo que un alumno va a retirarse, ¿sirve más comparar su actividad con la de TODOS
(un umbral fijo de clics) o con la suya propia de las primeras semanas (lo que hace KALLPA)?

Corte en la semana 8 del curso: solo se usa lo que se sabe hasta ese día y solo se cuenta a quien seguía
matriculado (quien ya se fue no necesita aviso). Validación cruzada agrupada por alumno (un alumno nunca está
a la vez en entrenamiento y prueba). Solo salen números agregados.

Para usarlo: deja en datos/oulad/ los archivos studentInfo.csv, studentRegistration.csv y clics_por_semana.csv
(el resumen semanal de studentVle.csv; ver docs/DATOS_REALES.md).
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold

from kallpa.config import REPORTS, ROOT

DATA_DIR = ROOT / "datos" / "oulad"
RESULT = ROOT / "kallpa" / "eval" / "oulad_resultado.json"     # resultado agregado (sí se sube a GitHub)
FUENTE = {"nombre": "OULAD · Open University Learning Analytics Dataset",
          "autores": "Kuzilek, Hlosta y Zdrahal (2017), Scientific Data 4:170171",
          "licencia": "CC BY 4.0", "url": "https://analyse.kmi.open.ac.uk/open_dataset"}
CORTE_SEMANA = 8              # se predice con las semanas 0..7
BASE = range(0, 4)            # su propia línea base: semanas 0–3
RECIENTE = range(6, 8)        # lo último que se ve: semanas 6–7
PRESUPUESTO = 0.15            # todos los sistemas avisan al 15 % de los alumnos


def available() -> bool:
    return all((DATA_DIR / f).is_file() for f in ["studentInfo.csv", "studentRegistration.csv", "clics_por_semana.csv"])


def build() -> tuple[pd.DataFrame, np.ndarray, np.ndarray]:
    keys = ["code_module", "code_presentation", "id_student"]
    info = pd.read_csv(DATA_DIR / "studentInfo.csv", na_values="?")
    reg = pd.read_csv(DATA_DIR / "studentRegistration.csv", na_values="?")
    clk = pd.read_csv(DATA_DIR / "clics_por_semana.csv")
    df = info.merge(reg, on=keys, how="left")
    df = df[~(df["date_unregistration"] <= CORTE_SEMANA * 7)]           # ya se había ido: no cuenta
    df = df[df["date_registration"].isna() | (df["date_registration"] <= 0)].reset_index(drop=True)
    clk = clk[(clk["semana"] < CORTE_SEMANA)].copy()
    clk["semana"] = clk["semana"].clip(lower=-1)                       # todo lo previo al inicio, junto
    wide = clk.pivot_table(index=keys, columns="semana", values="clics", aggfunc="sum", fill_value=0)
    wide.columns = [f"w{c}" if c >= 0 else "w_antes" for c in wide.columns]
    df = df.merge(wide.reset_index(), on=keys, how="left")
    weeks = [f"w{i}" for i in range(CORTE_SEMANA)]
    for c in ["w_antes", *weeks]:
        df[c] = df.get(c, 0).fillna(0)
    base = df[[f"w{i}" for i in BASE]].mean(axis=1)
    rec = df[[f"w{i}" for i in RECIENTE]].mean(axis=1)
    x = df[["w_antes", *weeks]].copy()
    x["base_personal"] = base
    x["reciente"] = rec
    x["cambio_personal"] = (rec + 1) / (base + 1)                     # < 1: bajó respecto a sí mismo
    x["semanas_sin_entrar"] = (df[weeks] == 0).sum(axis=1)
    racha = np.zeros(len(df), dtype=int)
    for c in weeks:                                                   # semanas seguidas sin entrar, al final
        racha = np.where(df[c] == 0, racha + 1, 0)
    x["racha_final_sin_entrar"] = racha
    # Comparación con su grupo (para el umbral fijo): percentil de su actividad reciente en su curso
    x["percentil_curso"] = rec.groupby([df["code_module"], df["code_presentation"]]).rank(pct=True)
    # Entregas hasta el corte (KALLPA mira «entrega menos de lo normal»)
    a = pd.read_csv(DATA_DIR / "assessments.csv", na_values="?")
    a = a[(a["assessment_type"] != "Exam") & (a["date"] <= CORTE_SEMANA * 7)]
    due = a.groupby(["code_module", "code_presentation"]).size().rename("entregas_debidas")
    sa = pd.read_csv(DATA_DIR / "studentAssessment.csv", na_values="?").merge(
        a[["id_assessment", "code_module", "code_presentation", "date"]], on="id_assessment")
    sa = sa[sa["date_submitted"] <= CORTE_SEMANA * 7]
    sa["tarde"] = (sa["date_submitted"] > sa["date"]).astype(int)
    ent = sa.groupby(keys).agg(entregas=("id_assessment", "size"), tardias=("tarde", "sum"), nota_media=("score", "mean"))
    df = df.merge(ent.reset_index(), on=keys, how="left").merge(due.reset_index(), on=["code_module", "code_presentation"], how="left")
    x["entregas_debidas"] = df["entregas_debidas"].fillna(0).to_numpy()
    x["entregas_hechas"] = df["entregas"].fillna(0).to_numpy()
    x["entregas_faltantes"] = np.maximum(0, x["entregas_debidas"] - x["entregas_hechas"])
    x["entregas_tardias"] = df["tardias"].fillna(0).to_numpy()
    x["nota_media"] = df["nota_media"].to_numpy()
    x["creditos"] = df["studied_credits"]
    x["intentos_previos"] = df["num_of_prev_attempts"]
    y = (df["final_result"] == "Withdrawn").to_numpy().astype(int)
    # «Bajo uso desde el inicio»: en sus primeras semanas ya entraba poco (cuartil inferior de su curso).
    # Se define SOLO con la línea base, sin mirar si bajó, para no favorecer a ningún sistema.
    q = base.groupby([df["code_module"], df["code_presentation"]]).rank(pct=True)
    estable_bajo = (q <= 0.25).to_numpy()
    groups = df["id_student"].to_numpy()
    x.attrs["estable_bajo"] = estable_bajo
    return x, y, groups


ABSOLUTO = ["w_antes", *[f"w{i}" for i in range(CORTE_SEMANA)], "reciente", "percentil_curso", "semanas_sin_entrar",
            "entregas_debidas", "entregas_hechas", "entregas_faltantes", "entregas_tardias", "nota_media",
            "creditos", "intentos_previos"]


def _oof(x: pd.DataFrame, y: np.ndarray, groups: np.ndarray, seed: int = 7) -> np.ndarray:
    out = np.zeros(len(y))
    cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=seed)
    for tr, te in cv.split(x, y, groups):
        m = HistGradientBoostingClassifier(max_depth=5, learning_rate=0.06, max_iter=300, l2_regularization=1.0,
                                           min_samples_leaf=60, random_state=seed)
        m.fit(x.iloc[tr], y[tr])
        out[te] = m.predict_proba(x.iloc[te])[:, 1]
    return out


def _metrics(name: str, score: np.ndarray, y: np.ndarray, estable_bajo: np.ndarray) -> dict:
    k = int(len(y) * PRESUPUESTO)
    alert = np.zeros(len(y), dtype=bool)
    alert[np.argsort(-score, kind="stable")[:k]] = True
    yb = y.astype(bool)
    return {"sistema": name, "auc": round(float(roc_auc_score(y, score)), 4),
            "precision": round(float(yb[alert].mean()), 4), "recall": round(float(alert[yb].mean()), 4),
            "falsa_alarma_bajo_uso_inicial": round(float(alert[estable_bajo & ~yb].mean()), 4)}


def evaluate() -> dict:
    if not available():
        return {"disponible": False, "fuente": FUENTE}
    x, y, groups = build()
    eb = x.attrs["estable_bajo"]
    sistemas = [
        _metrics("Umbral fijo (pocos clics frente al curso)", -x["percentil_curso"].to_numpy(), y, eb),
        _metrics("Línea base personal (regla simple)", -x["cambio_personal"].to_numpy(), y, eb),
        _metrics("Modelo solo con actividad absoluta", _oof(x[ABSOLUTO], y, groups), y, eb),
        _metrics("KALLPA (absoluta + cambio personal)", _oof(x, y, groups), y, eb),
    ]
    return {"disponible": True, "fuente": FUENTE, "alumnos": int(len(y)), "tasa_retiro": round(float(y.mean()), 4),
            "corte": f"semana {CORTE_SEMANA}", "presupuesto_alertas": PRESUPUESTO,
            "alumnos_bajo_uso_inicial": int(eb.sum()),
            "nota": (f"Todos los sistemas avisan al {int(PRESUPUESTO * 100)} % de los alumnos. «Bajo uso desde el inicio» = en "
                     "sus primeras 4 semanas ya entraba poco; la columna mide a cuántos de ellos que NO se retiraron se les avisó."),
            "validacion": "Validación cruzada de 5 partes agrupada por alumno, con datos hasta la semana 8.",
            "sistemas": sistemas}


def run() -> dict:
    """Con los datos: recalcula y guarda el resultado agregado. Sin datos (p. ej. en Render): usa el guardado."""
    if available():
        r = evaluate()
        RESULT.write_text(json.dumps(r, ensure_ascii=False, indent=2), "utf-8")
    elif RESULT.is_file():
        r = json.loads(RESULT.read_text("utf-8"))
    else:
        r = {"disponible": False, "fuente": FUENTE}
    REPORTS.mkdir(parents=True, exist_ok=True)
    (REPORTS / "oulad.json").write_text(json.dumps(r, ensure_ascii=False, indent=2), "utf-8")
    return r


def to_markdown(r: dict) -> str:
    if not r.get("disponible"):
        return "OULAD: sin datos en datos/oulad/."
    pct = lambda v: f"{100 * v:.1f} %"  # noqa: E731
    lines = [f"## Línea base personal · {r['fuente']['nombre']}",
             f"{r['alumnos']} matrículas · retiro {pct(r['tasa_retiro'])} · corte {r['corte']}.", "",
             "| Sistema | AUC | Precisión | Recall | Falsa alarma a quien entra poco desde el inicio y no se retiró |", "|---|---|---|---|---|"]
    for s in r["sistemas"]:
        lines.append(f"| {s['sistema']} | {s['auc']} | {pct(s['precision'])} | {pct(s['recall'])} | "
                     f"{pct(s['falsa_alarma_bajo_uso_inicial'])} |")
    return "\n".join(lines)
