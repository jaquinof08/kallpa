"""Fase 8: tutor separado por curso, material del docente y «Defiende tu código»."""
import json
from pathlib import Path

import pytest
from conftest import PWD, H, login

from kallpa.chat.service import Assistant, ChatSession
from kallpa.tutor import defense

CODIGO = """def suma_pares(lista):
    total = 0
    for n in lista:
        if n % 2 == 0:
            total += n
    return total
"""


# --- Defiende tu código: análisis seguro ----------------------------------------------------------
def test_el_codigo_del_alumno_nunca_se_ejecuta(tmp_path):
    marca = tmp_path / "ejecutado.txt"
    malicioso = f"import os\nos.system('echo hackeado > {marca}')\nopen(r'{marca}', 'w').write('x')\n"
    defense.analyze(malicioso)
    defense.questions_offline(defense.analyze(malicioso))
    defense.evaluate(malicioso, ["¿a?", "¿b?", "¿c?"], ["x", "y", "z"], chain=["offline"])
    assert not marca.exists()


def test_analiza_estructura():
    f = defense.analyze(CODIGO)
    assert f.valido and "suma_pares" in f.funciones and ("total", "0") in f.acumuladores
    assert any("for n in lista" in b for b in f.bucles) and any("n % 2 == 0" in c for c in f.condiciones)
    qs = defense.questions_offline(f)
    assert len(qs) == 3 and all("?" in q for q in qs) and "`total`" in qs[0]


def test_error_de_sintaxis_no_rompe():
    f = defense.analyze("def f(:\n  return")
    assert not f.valido and "línea" in f.error
    assert "sintaxis" in defense.questions_offline(f)[0]


def test_evaluacion_sin_ia():
    qs = defense.questions_offline(defense.analyze(CODIGO))
    buenas = ["total empieza en 0 porque es un acumulador y si empezara en otro valor la suma saldría mal",
              "en cada vuelta revisa n y si es par lo suma a total, así recorro toda la lista",
              "si n % 2 es 0 es par entonces lo sumo; los impares no cumplen y se ignoran"]
    ev, nivel, prov = defense.evaluate(CODIGO, qs, buenas, chain=["offline"])
    assert nivel == "alta" and prov == "offline"
    ev, nivel, _ = defense.evaluate(CODIGO, qs, ["no sé", "", "ok"], chain=["offline"])
    assert nivel == "baja" and all(e["nivel"] == "baja" for e in ev)


def test_preguntas_de_la_ia_se_validan(monkeypatch):
    good = json.dumps(["¿Por qué total empieza en 0?", "¿Qué pasa con una lista vacía?", "¿Cómo lo probaste?"])
    monkeypatch.setattr(defense.llm, "complete", lambda m, chain=None: (good, "groq"))
    qs, prov = defense.make_questions("pares", CODIGO)
    assert prov == "groq" and len(qs) == 3
    monkeypatch.setattr(defense.llm, "complete", lambda m, chain=None: ("no es JSON", "groq"))
    qs, prov = defense.make_questions("pares", CODIGO)
    assert prov == "offline" and len(qs) == 3


def test_la_ia_no_puede_poner_alta_a_una_respuesta_vacia(monkeypatch):
    fake = json.dumps([{"nivel": "alta", "comentario": "Excelente"}] * 3)
    monkeypatch.setattr(defense.llm, "complete", lambda m, chain=None: (fake, "groq"))
    ev, nivel, _ = defense.evaluate(CODIGO, ["¿a?", "¿b?", "¿c?"], ["", "", ""])
    assert all(e["nivel"] == "baja" for e in ev) and nivel == "baja"


# --- Asistente y tutor separados ----------------------------------------------------------------
def test_asistente_envia_programacion_al_tutor():
    r = Assistant().reply("cómo hago un bucle for en python", ChatSession())
    assert r.get("ir_a_tutor") is True


# --- API --------------------------------------------------------------------------------------
def test_tutor_por_curso(client):
    login(client, "alumno1")
    cursos = client.get("/api/cursos").json()
    assert any(c["id"] == "PROG1" for c in cursos)
    r = client.post("/api/tutor/chat", json={"curso_id": "PROG1", "mensaje": "Hazme el ejercicio de sumar pares"},
                    headers=H).json()
    assert r["agente"] == "tutor" and r["nivel"] == 1
    r = client.post("/api/tutor/chat", json={"curso_id": "PROG1", "mensaje": "cómo uso pandas"}, headers=H).json()
    assert r["tema"] == "fuera_del_material"
    assert client.post("/api/tutor/chat", json={"curso_id": "NOEXISTE", "mensaje": "hola"}, headers=H).status_code == 404


def test_docente_sube_material_y_el_tutor_lo_usa(client):
    login(client, "docente1")
    material = ("# Semana 9\n## Recursión\nUna función recursiva se llama a sí misma. Siempre necesita un caso base "
                "que detenga las llamadas, por ejemplo cuando la lista está vacía.\n")
    assert client.post("/api/docente/materiales", json={"curso_id": "PROG1", "titulo": "Semana 9",
                                                        "contenido": "corto"}, headers=H).status_code == 422
    r = client.post("/api/docente/materiales", json={"curso_id": "PROG1", "titulo": "Semana 9", "contenido": material},
                    headers=H)
    assert r.status_code == 200 and r.json()["secciones"] == 1
    mats = client.get("/api/docente/materiales?curso_id=PROG1").json()["materiales"]
    assert any(m["titulo"] == "Semana 9" for m in mats)
    login(client, "alumno1")
    r = client.post("/api/tutor/chat", json={"curso_id": "PROG1", "mensaje": "qué es una función recursiva y el caso base"},
                    headers=H).json()
    assert any("Semana 9" in f for f in r["fuentes"])
    login(client, "docente1")
    mid = next(m["id"] for m in mats if m["titulo"] == "Semana 9")
    assert client.post(f"/api/docente/materiales/{mid}/quitar", headers=H).status_code == 200


def test_otro_docente_no_ve_el_curso(client):
    from kallpa import db
    from kallpa.web.security import hash_password
    with db.session() as s:
        if not s.query(db.User).filter_by(username="docente2").first():
            s.add(db.User(username="docente2", role="docente", password_hash=hash_password(PWD)))
            s.commit()
    login(client, "docente2")
    assert client.get("/api/cursos").json() == []
    assert client.get("/api/docente/materiales?curso_id=PROG1").status_code == 404
    assert client.get("/api/docente/defensas?curso_id=PROG1").status_code == 404


def test_defensa_completa(client):
    login(client, "alumno1")
    r = client.post("/api/tutor/defensa", json={"curso_id": "PROG1", "ejercicio": "Lab 3 – pares", "codigo": CODIGO},
                    headers=H)
    assert r.status_code == 200
    d = r.json()
    assert len(d["preguntas"]) == 3
    resp = ["total empieza en 0 porque acumula la suma de los pares, si empieza en otro valor sale mal",
            "en cada vuelta reviso n y si es par lo sumo a total, así recorro toda la lista",
            "lo probé con [1,2,3,4] y esperaba 6 porque 2 + 4 son los pares"]
    ev = client.post(f"/api/tutor/defensa/{d['id']}/respuestas", json={"respuestas": resp}, headers=H)
    assert ev.status_code == 200 and ev.json()["nivel_global"] in {"alta", "media", "baja"}
    assert client.post(f"/api/tutor/defensa/{d['id']}/respuestas", json={"respuestas": resp}, headers=H).status_code == 409
    assert client.get("/api/docente/defensas?curso_id=PROG1").status_code == 403
    login(client, "docente1")
    lista = client.get("/api/docente/defensas?curso_id=PROG1").json()
    assert any(x["id"] == d["id"] for x in lista)
    det = client.get(f"/api/docente/defensas/{d['id']}").json()
    assert det["codigo"].startswith("def suma_pares") and len(det["respuestas"]) == 3


def test_otro_alumno_no_responde_defensa_ajena(client):
    login(client, "alumno1")
    d = client.post("/api/tutor/defensa", json={"curso_id": "PROG1", "ejercicio": "Lab 4", "codigo": CODIGO},
                    headers=H).json()
    login(client, "alumno2")
    r = client.post(f"/api/tutor/defensa/{d['id']}/respuestas", json={"respuestas": ["a b c d", "a b c d", "a b c d"]},
                    headers=H)
    assert r.status_code == 404


@pytest.mark.parametrize("path", ["kallpa/tutor/defense.py"])
def test_defense_no_usa_exec_ni_eval(path):
    src = (Path(__file__).resolve().parent.parent / path).read_text("utf-8")
    for forbidden in ("exec(", "eval(", "compile(", "__import__", "subprocess", "os.system"):
        assert forbidden not in src


# Defensa oral: decisión, caso borde y rendimiento (o concurrencia si el código la usa) ----------
def test_defensa_pregunta_caso_borde_y_rendimiento_concretos():
    prom = "def promedio(notas):\n    total = 0\n    for n in notas:\n        total += n\n    return total / len(notas)\n"
    f = defense.analyze(prom)
    qs = defense.questions_offline(f)
    assert defense.plan(f) == ["logica", "caso_borde", "rendimiento"]
    assert "línea 5" in qs[1] and "cero datos" in qs[1]
    anidado = "def f(xs):\n    n = 0\n    for i in xs:\n        for j in xs:\n            n += 1\n    return n\n"
    assert "líneas 3 y 4" in defense.questions_offline(defense.analyze(anidado))[2]
    hilos = "import threading\ncuenta = 0\ndef sumar():\n    global cuenta\n    cuenta += 1\n"
    assert defense.plan(defense.analyze(hilos))[2] == "concurrencia"


def test_defensa_exige_casos_concretos_y_marca_terminado():
    prom = "def promedio(notas):\n    total = 0\n    for n in notas:\n        total += n\n    return total / len(notas)\n"
    qs = defense.questions_offline(defense.analyze(prom))
    vagas = ["Empieza en cero porque así suma bien todo lo que viene después", "Funciona bien con cualquier dato que le pase",
             "Es rápido, no hay problema con eso para nada"]
    ev, nivel, _ = defense.evaluate(prom, qs, vagas, chain=["offline"])
    assert ev[1]["nivel"] == "media" and ev[2]["nivel"] == "media"
    buenas = ["Empieza en 0 porque es el neutro de la suma y así no altero el total",
              "Si notas está vacía len es cero y da ZeroDivisionError, debería devolver 0 o avisar",
              "Recorre una sola vez la lista, con un millón tarda proporcional al tamaño"]
    _, nivel, _ = defense.evaluate(prom, qs, buenas, chain=["offline"])
    assert nivel == "alta" and defense.ESTADOS[nivel][0] == "terminado"


def test_defensa_no_termina_si_el_caso_borde_quedo_flojo():
    tipos = ["logica", "caso_borde", "rendimiento"]
    r = [{"nivel": "alta"}, {"nivel": "media"}, {"nivel": "alta"}]
    assert defense.verdict(r, "alta", tipos)[0] == "casi"
    assert defense.verdict([{"nivel": "alta"}] * 3, "alta", tipos)[0] == "terminado"
