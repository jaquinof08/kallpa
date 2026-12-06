import pandas as pd

from kallpa.data import synth
from kallpa.detect import model as risk_model
from kallpa.detect.features import MODEL_FEATURES, build_features, explain


def test_datos_reproducibles():
    a = synth.generate(n_hist=300, n_activos=50, save=False)
    b = synth.generate(n_hist=300, n_activos=50, save=False)
    pd.testing.assert_frame_equal(a["historico"], b["historico"])


def test_modelo_no_usa_grupos_ni_deuda_cruda():
    for col in ["turno", "trabaja", "primera_generacion", "deuda_actual", "cuotas_vencidas"]:
        assert col not in MODEL_FEATURES


def _row(**kw):
    base = dict(d_asistencia=0, d_lms=0, d_entregas=0, d_promedio=0, cursos_en_riesgo=0, bloquea_matricula=0,
                cuotas_fuera_de_costumbre=0, tramite_pendiente=0, cuotas_vencidas=0, sin_historial=0,
                asistencia=90, base_asistencia=90, lms_semanal=6, base_lms_semanal=6, entregas_pct=90,
                base_entregas_pct=90, promedio_parcial=14, deuda_actual=0, deuda_ciclo_anterior=0,
                habito_pago="puntual")
    base.update(kw)
    return pd.Series(base)


def test_deuda_habitual_nunca_es_motivo():
    """El caso de quien paga a fin de ciclo: tiene deuda pero no hay motivo de riesgo."""
    r = _row(cuotas_vencidas=2, deuda_actual=1000, habito_pago="fin_de_ciclo")
    motivos, notas = explain(r)
    assert motivos == []
    assert any("NO cuenta como riesgo" in n for n in notas)


def test_sin_motivos_no_hay_alerta_aunque_riesgo_alto():
    df = pd.DataFrame([_row(cuotas_vencidas=2, deuda_actual=1000, habito_pago="fin_de_ciclo")])
    out = risk_model.alerts(df, [0.99])
    assert not bool(out["alerta"].iloc[0])


def test_caida_frente_a_su_costumbre_es_motivo():
    motivos, _ = explain(_row(d_asistencia=-3, asistencia=70, base_asistencia=90))
    assert any("asistencia" in m for m in motivos)


def test_linea_base_personal_detecta_caida():
    d = synth.generate(n_hist=400, n_activos=10, save=False)
    f = build_features(d["historico"], d["historial_ciclos"])
    caidos = f[f["_shock_academico"] == 1]["d_asistencia"].mean()
    normales = f[(f["_shock_academico"] == 0) & (f["_desconexion"] == 0)]["d_asistencia"].mean()
    assert caidos < normales - 2


def test_evaluacion_supera_a_eduagent(trained):
    from kallpa.eval.compare import evaluate_detection, evaluate_supports
    det = evaluate_detection()
    k, e = det["sistemas"][0], det["sistemas"][1]
    assert k["precision"] > e["precision"]
    assert k["falsa_alarma_fin_de_ciclo"] < e["falsa_alarma_fin_de_ciclo"]
    sup = evaluate_supports()
    assert sup["kallpa"] > sup["por_riesgo"] > sup["al_azar"]
