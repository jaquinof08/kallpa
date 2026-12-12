"""Fallas encontradas al probar la página con Playwright (6 de diciembre de 2026)."""
from datetime import datetime

from conftest import H, login

from kallpa.chat import wellbeing
from kallpa.chat.service import Assistant, ChatSession
from kallpa.tutor import guards
from kallpa.tutor import tutor as T
from kallpa.web import app as webapp

CODIGO_SIN_DOS_PUNTOS = "nums = [1, 2, 3]\nfor n in nums\n    print(n)"


# 1. Fechas: deben llevar zona horaria (antes se veían 5 horas adelantadas en Perú) ----------------
def test_fechas_de_auditoria_llevan_zona_horaria(client):
    login(client, "admin1")
    filas = client.get("/api/admin/auditoria").json()
    assert filas and all(datetime.fromisoformat(f["creado"]).tzinfo is not None for f in filas)


# 2. El tutor lee el error de sintaxis del código pegado (sin ejecutarlo) ---------------------------
def test_error_de_sintaxis_se_detecta_sin_ejecutar():
    assert guards.syntax_problem(CODIGO_SIN_DOS_PUNTOS) == ("SyntaxError", 2, "for n in nums")
    assert guards.syntax_problem("if x:\nprint(1)")[0] == "IndentationError"
    assert guards.syntax_problem("x = 1\nprint(x)") is None
    assert guards.syntax_problem("__import__('os').system('echo hola')") is None  # se lee, nunca se ejecuta


def test_tutor_habla_del_error_y_no_de_otro_tema():
    r = T.Tutor(chain=["offline"]).respond("¿por qué me sale este error?", T.TutorSession(), code=CODIGO_SIN_DOS_PUNTOS)
    assert "línea 2" in r["respuesta"] and r["tema"] == "Errores frecuentes y cómo leerlos"
    assert all("Errores frecuentes" in f for f in r["fuentes"])
    assert "for n in nums:" not in r["respuesta"]  # no da la corrección exacta


# 3. Malestar dicho con otras palabras ------------------------------------------------------------
def test_malestar_con_otras_palabras():
    for m in ["me siento muy agobiado con todo", "estoy abrumada", "ando super estresado", "no puedo con todo"]:
        assert wellbeing.check(m) == "malestar", m
    for m in ["no me siento mal, estoy bien", "no estoy estresado", "estoy solucionando un bucle"]:
        assert wellbeing.check(m) is None, m
    assert wellbeing.check("no quiero vivir") == "crisis"


# 4. Si ofrecimos un consejero, el «sí» avisa al consejero (no a otro equipo) -----------------------
def test_si_a_la_oferta_de_retencion_menciona_al_consejero():
    a, s = Assistant(), ChatSession()
    a.reply("Quiero dejar la universidad", s)
    r = a.reply("sí", s)
    assert "consejero" in r["respuesta"] and r["crear_derivacion"]["nivel"] == "retencion"


def test_web_dice_a_quien_se_aviso(client):
    login(client, "alumno1")
    client.post("/api/chat", json={"mensaje": "Quiero dejar la universidad"}, headers=H)
    r = client.post("/api/chat", json={"mensaje": "sí"}, headers=H).json()
    assert r["aviso_bienestar"] and r["aviso_a"] == "tu consejero"


# 5. La carga de la página no produce errores 401 en la consola -----------------------------------
def test_estado_de_sesion_sin_401(client):
    client.post("/api/logout", headers=H)
    client.cookies.clear()
    r = client.get("/api/sesion")
    assert r.status_code == 200 and r.json() == {"conectado": False}
    login(client, "docente1")
    assert client.get("/api/sesion").json()["role"] == "docente"


# 6. El tablero del docente no muestra nombres internos -------------------------------------------
def test_tablero_sin_nombres_internos(client):
    login(client, "docente1")
    temas = [t["tema"] for t in client.get("/api/docente/tablero").json()["temas"]]
    assert all("_" not in t for t in temas)


# 7. Límite de intentos: la IP real en Render sale de Cloudflare, no de X-Forwarded-For ------------
class _Req:
    def __init__(self, headers, host="10.0.0.1"):
        self.headers = headers
        self.client = type("C", (), {"host": host})()


def test_ip_real_detras_de_cloudflare(monkeypatch):
    monkeypatch.setattr(webapp, "TRUST_CLOUDFLARE", True)
    req = _Req({"cf-connecting-ip": "190.12.1.5", "x-forwarded-for": "1.2.3.4, 190.12.1.5"})
    assert webapp._client_ip(req) == "190.12.1.5"
    monkeypatch.setattr(webapp, "TRUST_CLOUDFLARE", False)
    assert webapp._client_ip(req) == "10.0.0.1"  # fuera de Render no se confía en cabeceras


def test_salud_del_sistema_solo_admin_y_con_id_de_peticion(client):
    login(client, "alumno1")
    r = client.get("/api/sesion")
    assert "ia" in r.json() and r.headers.get("x-request-id")
    assert client.get("/api/admin/salud").status_code == 403
    login(client, "admin1")
    h = client.get("/api/admin/salud").json()
    assert h["base_de_datos"]["ok"] and "cadena" in h["ia"] and isinstance(h["tutor_por_proveedor"], dict)
    assert not any(k in str(h) for k in ("password", "GROQ_API_KEY", "DATABASE_URL"))


def test_presupuesto_por_apoyo_en_el_resumen(client):
    login(client, "consejero1")
    res = client.get("/api/consejero/casos").json()["resumen"]
    assert res["presupuesto"] > 0 and res["por_apoyo"] and all(v > 0 for v in res["por_apoyo"].values())
