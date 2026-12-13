"""Becas en el asistente del alumno y PDF del docente para el tutor."""
import base64

import pandas as pd
import pytest
from conftest import H, login
from pdf_min import _pdf  # noqa: E402

from kallpa.chat import becas
from kallpa.chat.service import Assistant, ChatSession
from kallpa.tutor import pdf_text

SILABO = [
    "Semana 1 Variables y tipos\nUna variable guarda un valor. En Python no se declara el tipo.\n" * 4,
    "Semana 2 Condicionales\nif evalua una condicion booleana y elige un camino.\n" * 4,
    "Semana 3 Recursion\nUna funcion recursiva se llama a si misma y necesita un caso base para terminar.\n" * 4,
]


# ---------- PDF ----------

def test_pdf_se_convierte_en_secciones_con_pagina():
    md, n = pdf_text.extract(_pdf(SILABO, comprimir=True), "Sílabo Programación I")
    assert n == 3 and md.startswith("# Sílabo Programación I")
    assert "## Sílabo Programación I · pág. 1 · Semana 1" in md and "caso base" in md


def test_pdf_rechaza_lo_que_no_es_pdf_escaneado_o_gigante():
    with pytest.raises(ValueError, match="no es un PDF"):
        pdf_text.extract(b"MZ\x90\x00 esto es un ejecutable" * 20, "x")
    with pytest.raises(ValueError, match="escaneado"):
        pdf_text.extract(_pdf(["", ""]), "x")
    with pytest.raises(ValueError, match="10 MB"):
        pdf_text.extract(b"%PDF-" + b"0" * (pdf_text.MAX_BYTES + 1), "x")
    with pytest.raises(ValueError, match="dañado"):
        pdf_text.extract(b"%PDF-1.4\n basura sin estructura", "x")


def test_pdf_no_puede_inventar_secciones():
    md, _ = pdf_text.extract(_pdf(["## Falso titulo\n" + "texto normal de la guia " * 20]), "Guía")
    assert "\n## Falso" not in md


def test_docente_sube_pdf_y_el_tutor_lo_cita(client):
    login(client, "docente1")
    b64 = base64.b64encode(_pdf(SILABO)).decode()
    r = client.post("/api/docente/materiales/pdf", json={"curso_id": "PROG1", "titulo": "Sílabo PDF", "pdf_base64": b64},
                    headers=H)
    assert r.status_code == 200, r.text
    assert r.json()["paginas"] == 3 and r.json()["secciones"] >= 1
    malo = base64.b64encode(b"no soy un pdf " * 20).decode()
    r = client.post("/api/docente/materiales/pdf", json={"curso_id": "PROG1", "titulo": "Otro", "pdf_base64": malo},
                    headers=H)
    assert r.status_code == 400 and "PDF" in r.json()["detail"]
    login(client, "alumno1")
    assert client.post("/api/docente/materiales/pdf", json={"curso_id": "PROG1", "titulo": "x", "pdf_base64": b64},
                       headers=H).status_code == 403
    r = client.post("/api/tutor/chat", json={"curso_id": "PROG1", "mensaje": "qué necesita una función recursiva caso base"},
                    headers=H).json()
    assert any("Sílabo PDF" in f for f in r["fuentes"])
    login(client, "docente1")
    mid = r = [m for m in client.get("/api/docente/materiales?curso_id=PROG1").json()["materiales"]
               if m["titulo"] == "Sílabo PDF"][0]["id"]
    assert client.post(f"/api/docente/materiales/{mid}/quitar", headers=H).status_code == 200


# ---------- Becas ----------

def _alumno(**kw):
    base = {"promedio_parcial": 13.0, "deuda_actual": 0, "cuotas_vencidas": 0, "bloquea_matricula": 0, "ciclo_actual": 5}
    return pd.Series(base | kw)


def test_becas_segun_perfil():
    alto = becas.match(_alumno(promedio_parcial=16.2))
    assert "excelencia" in [b["id"] for b in alto["puedes"]]
    bajo = becas.match(_alumno(promedio_parcial=10.0, cuotas_vencidas=2))
    ids = [b["id"] for b in bajo["puedes"]]
    assert "fraccionamiento" in ids and "excelencia" not in ids and "socioeconomica" not in ids
    # Universidad privada: Beca Permanencia (solo públicas) no aplica, y Beca 18 es para ingresantes
    no = [b["id"] for b in alto["no_aplica"]]
    assert "permanencia" in no and "beca18" in no


def test_catalogo_tiene_enlace_oficial_y_marca_las_internas():
    for b in becas.CATALOGO:
        if b["origen"] == "pronabec":
            assert b["url"].startswith("https://www.gob.pe/") or b["url"].startswith("https://www.pronabec.gob.pe/")
        else:
            assert b["url"] is None


def test_asistente_responde_becas_con_aviso():
    a = Assistant()
    r = a.reply("¿a qué becas puedo postular?", ChatSession(), student=_alumno(promedio_parcial=15.5))
    assert r["agente"] == "becas" and "Beca de Excelencia" in r["respuesta"]
    assert "página oficial" in r["respuesta"] and "(ejemplo)" in r["respuesta"]
    # Si dice que deja la carrera por plata, primero va retención (no se reemplaza por la lista de becas)
    r = a.reply("voy a dejar la universidad porque no tengo plata ni beca", ChatSession(), student=_alumno())
    assert r["agente"] != "becas"


def test_consejero_ve_becas_si_el_motivo_es_economico():
    assert becas.suggestions_for_case(["Tiene 2 cuotas vencidas"])
    assert becas.suggestions_for_case(["Bajó su asistencia"]) == []
    # Con promedio 8 no se sugiere la socioeconómica (pide 11): mismo filtro que ve el alumno
    bajo = becas.suggestions_for_case(["Tiene S/ 480 que le bloquearía la matrícula"], _alumno(promedio_parcial=8.1, deuda_actual=480))
    assert "Beca Socioeconómica" not in bajo and "Microayuda o fraccionamiento de deuda" in bajo
    ok = becas.suggestions_for_case(["Tiene 2 cuotas vencidas"], _alumno(promedio_parcial=13, cuotas_vencidas=2))
    assert "Beca Socioeconómica" in ok


def test_api_becas_solo_alumno(client):
    login(client, "alumno1")
    r = client.get("/api/alumno/becas")
    assert r.status_code == 200 and r.json()["verificado"] == becas.VERIFICADO and r.json()["no_aplica"]
    login(client, "consejero1")
    assert client.get("/api/alumno/becas").status_code == 403
