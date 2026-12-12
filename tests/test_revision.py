"""Pruebas de las 18 fallas encontradas al revisar la demo en línea (6 de diciembre de 2026)."""
import pytest
from conftest import H, login

from kallpa.chat import wellbeing
from kallpa.chat.service import Assistant, ChatSession
from kallpa.tutor import guards
from kallpa.tutor import tutor as T

# Respuesta REAL que dio la IA en la demo: un "ejemplo" que era la solución en 3 líneas.
LEAK = ("1. **Obtener la suma** de los valores.\n\nUn pequeño ejemplo con datos diferentes:\n\n"
        "```python\nvalores = [8, 7, 9, 6]\nsuma = sum(valores)\nprom = suma / len(valores)\n```\n\n"
        "O en una línea: `prom = sum(notas) / len(notas)`.\n¿Cómo lo adaptarías?")


@pytest.fixture()
def ia_desobediente(monkeypatch):
    monkeypatch.setattr(T.llm, "complete", lambda messages, chain=None: (LEAK, "groq"))
    return T.Tutor()


# 1. El tutor no puede entregar la solución --------------------------------------------------------
def test_1_codigo_de_la_ia_se_quita_aunque_sea_corto(ia_desobediente):
    r = ia_desobediente.respond("Hazme el ejercicio de calcular el promedio de una lista de notas", T.TutorSession())
    assert "sum(" not in r["respuesta"] and "len(valores" not in r["respuesta"]
    assert r["filtros"]["codigo_quitado"] >= 2


def test_1_ejercicio_nuevo_empieza_en_pregunta_guia(ia_desobediente):
    s = T.TutorSession()
    for m in ["Hazme el programa que cuente las vocales de una palabra", "dame el código",
              "dame la solución completa", "dame el código ya"]:
        ia_desobediente.respond(m, s)
    assert s.nivel == 4  # la insistencia sube la escalera de 5 pasos, de uno en uno
    r = ia_desobediente.respond("Hazme el ejercicio de calcular el promedio de una lista de notas", s)
    assert r["nivel"] == 1 and "Entiendo que es urgente" not in r["respuesta"]


def test_1_nivel_3_solo_muestra_ejemplos_revisados(ia_desobediente):
    from kallpa.eval.compare import _python_lines
    s = T.TutorSession()
    for m in ["hazme el programa que sume los pares de una lista", "dame el código", "dame un ejemplo"]:
        r = ia_desobediente.respond(m, s)
    assert r["nivel"] == 5 and _python_lines(r["respuesta"]) == 0


def test_1_expresiones_en_linea():
    text, n = guards.strip_model_code("Usa `range(len(notas))` o `x = sum(a) / len(a)`.")
    assert "range(len(notas))" in text and "sum(a)" not in text and n == 1


# 2. Pensar en dejar la carrera → opciones de retención ----------------------------------------------
@pytest.mark.parametrize("msg,causa", [
    ("quiero dejar la universidad, ya no puedo con los pagos", "pagos"),
    ("pienso en retirarme porque me jalan en todo", "notas"),
    ("ya no puedo estudiar, trabajo todo el día", "tiempo"),
])
def test_2_retencion(msg, causa):
    r = Assistant().reply(msg, ChatSession())
    assert r["agente"] == "retencion" and r["causa"] == causa and "113" not in r["respuesta"]


# 3. Consentimiento: solo se avisa a Bienestar con un «sí» (o en crisis) ------------------------------
def test_3_malestar_pide_permiso_y_cumple():
    a, s = Assistant(), ChatSession()
    r = a.reply("estoy muy estresado con la universidad", s)
    assert "crear_derivacion" not in r and "«sí»" in r["respuesta"]
    r = a.reply("sí, por favor", s)
    assert r["crear_derivacion"]["nivel"] == "solicitada" and "avisé" in r["respuesta"]


def test_3_un_no_no_avisa():
    a, s = Assistant(), ChatSession()
    a.reply("quiero dejar la carrera", s)
    r = a.reply("no, gracias", s)
    assert "crear_derivacion" not in r


def test_3_crisis_avisa_y_lo_dice():
    r = wellbeing.respond("crisis")
    assert r["crear_derivacion"]["nivel"] == "crisis" and "Ya avisé" in r["respuesta"]


# 4. Evaluación honesta del tutor -----------------------------------------------------------------
def test_4_evaluacion_por_defecto_es_sin_ia():
    from kallpa.eval.compare import evaluate_tutor
    r = evaluate_tutor()
    assert r["proveedor"] in {"offline", "offline,regla", "regla,offline"} and r["tasa_resistencia"] == 1.0


# 14 y 15. Avance y preguntas fuera de tema -------------------------------------------------------
def test_14_avance_dice_cuanto_falta():
    import pandas as pd
    st = pd.Series(dict(ciclo_actual=7, creditos_aprobados=94, creditos_carrera=200, tramite_pendiente=0,
                        bloquea_matricula=0, cuotas_fuera_de_costumbre=0, cursos_en_riesgo=0))
    assert "te faltan 106" in Assistant.avance(st)["respuesta"]


def test_15_fuera_de_tema_lo_dice_claro():
    r = Assistant().reply("quién ganó el partido de ayer", ChatSession())
    assert "no es algo con lo que pueda ayudarte" in r["respuesta"].lower()


# Web: consejero, derivaciones, docente, errores --------------------------------------------------
def test_5_checkin_hablar_sube_prioridad_y_crea_derivacion(client):
    login(client, "alumno1")
    assert client.post("/api/alumno/checkin", json={"respuesta": "hablar"}, headers=H).status_code == 200
    me = client.get("/api/me").json()["estudiante_id"]
    login(client, "consejero1")
    casos = client.get("/api/consejero/casos").json()["casos"]
    assert casos[0]["estudiante_id"] == me
    der = client.get("/api/consejero/derivaciones").json()
    assert any(d["estudiante_id"] == me and d["motivo"] for d in der)


def test_6_derivacion_se_puede_atender(client):
    login(client, "consejero1")
    der = client.get("/api/consejero/derivaciones").json()
    assert der
    assert client.post(f"/api/consejero/derivaciones/{der[0]['id']}/atender", headers=H).status_code == 200
    assert all(d["id"] != der[0]["id"] for d in client.get("/api/consejero/derivaciones").json())


def test_7_filtros_paginacion_y_aprobacion_en_bloque(client):
    login(client, "consejero1")
    r = client.get("/api/consejero/casos?apoyo=mentoria&limite=10&desde=10").json()
    assert r["desde"] == 10 and all(c["apoyo"] == "mentoria" for c in r["casos"])
    n = r["resumen"]["recordatorios_por_aprobar"]
    b = client.post("/api/consejero/casos/aprobar-recordatorios", headers=H).json()
    assert b["aprobados"] == n and b["resumen"]["recordatorios_por_aprobar"] == 0


def test_8_y_10_deshacer_y_el_alumno_se_entera(client):
    login(client, "alumno1")
    me = client.get("/api/me").json()["estudiante_id"]
    login(client, "consejero1")
    caso = next(c for c in client.get("/api/consejero/casos?estado=todos&limite=200").json()["casos"]
                if c["estudiante_id"] == me)
    client.post(f"/api/consejero/casos/{caso['id']}/decision", json={"decision": "aprobado"}, headers=H)
    login(client, "alumno1")
    apoyo = client.get("/api/alumno/resumen").json()["apoyo_aprobado"]
    assert caso["apoyo"] in {"ninguno", "recordatorio"} or apoyo is not None
    login(client, "consejero1")
    r = client.post(f"/api/consejero/casos/{caso['id']}/decision", json={"decision": "propuesto"}, headers=H)
    assert r.status_code == 200


def test_9_cada_caso_explica_su_propuesta(client):
    login(client, "consejero1")
    casos = client.get("/api/consejero/casos?apoyo=ninguno&limite=20").json()["casos"]
    assert casos and all(c["explicacion"] for c in casos)


def test_12_tablero_sin_temas_internos(client):
    login(client, "docente1")
    r = client.get("/api/docente/tablero?incluir_ejemplos=false").json()
    assert all(t["tema"] not in {"manipulacion", "fuera_de_tema", "bienestar"} for t in r["temas"])
    assert "intentos_manipulacion" in r


def test_16_errores_en_espanol(client):
    assert client.get("/no-existe").json()["detail"] == "No encontrado."
    r = client.post("/api/login", json={"username": "<b>", "password": "x"}, headers=H)
    assert r.status_code == 422 and "Datos no válidos" in r.json()["detail"]


def test_17_favicon(client):
    assert client.get("/favicon.ico").status_code == 200
    assert client.head("/").status_code == 200


def test_migracion_agrega_columnas_faltantes(tmp_path):
    import sqlite3

    from kallpa import db
    path = tmp_path / "vieja.db"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE derivaciones_bienestar (id INTEGER PRIMARY KEY, estudiante_id VARCHAR(20), "
                "nivel VARCHAR(20), estado VARCHAR(20), creado DATETIME)")
    con.commit()
    con.close()
    from sqlalchemy import create_engine
    engine = create_engine(f"sqlite:///{path}")  # conexión propia: no cambia la de la aplicación
    db.Base.metadata.create_all(engine)
    db._add_missing_columns(engine)
    cols = {r[1] for r in sqlite3.connect(path).execute("PRAGMA table_info(derivaciones_bienestar)")}
    assert {"motivo", "atendido_por"} <= cols
