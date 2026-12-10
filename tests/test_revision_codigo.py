"""«Aquí sí, por aquí no»: el tutor señala líneas concretas del código del alumno, sin ejecutarlo ni corregirlo."""
import pytest

from kallpa.tutor import guards
from kallpa.tutor import tutor as T
from kallpa.tutor.review import review

BIEN = "def suma_pares(nums):\n    total = 0\n    for n in nums:\n        if n % 2 == 0:\n            total += n\n    return total\n"
REINICIA = "def suma_pares(nums):\n    for n in nums:\n        total = 0\n        if n % 2 == 0:\n            total += n\n    return total\n"


def _revisar(code):
    return [(f.linea, f.explicacion) for f in review(code) if f.tipo == "revisar"]


@pytest.mark.parametrize("code, linea, palabra", [
    (REINICIA, 3, "CADA vuelta"),
    ("def f(nums):\n    total = 0\n    for n in nums:\n        total += n\n    print(total)\n", 5, "no lo devuelve"),
    ("def f(nums):\n    total = 0\n    for n in nums:\n        total += n\n        return total\n", 5, "primera vuelta"),
    ("def f(nums):\n    for n in nums:\n        total += n\n    return total\n", 3, "valor inicial"),
    ("def f(nums):\n    total = 0\n    for n in nums:\n        total += nums\n    return total\n", 4, "toda la colección"),
    ("def f(xs):\n    for i in range(len(xs) + 1):\n        x = xs[i]\n", 2, "IndexError"),
    ("def f(nums):\n    nums = [1, 2, 3]\n    t = 0\n    for n in nums:\n        t += n\n    return t\n", 2, "datos fijos"),
    ("def f(xs):\n    for x in xs:\n        if x < 0:\n            xs.remove(x)\n    return xs\n", 4, "misma lista"),
])
def test_detecta_el_error_en_su_linea(code, linea, palabra):
    probs = _revisar(code)
    assert probs and probs[0][0] == linea and palabra in probs[0][1]


def test_codigo_correcto_solo_tiene_cosas_bien():
    found = review(BIEN)
    assert found and all(f.tipo == "bien" for f in found)
    assert {f.linea for f in found} >= {2, 6}  # valor inicial antes del bucle y return después


def test_no_ejecuta_ni_se_cae_con_codigo_raro():
    assert review("__import__('os').system('echo hola')") == []
    assert review("x = (" * 300) == []
    assert review("") == []


def test_nivel_1_pregunta_y_nivel_2_explica_sin_dar_la_correccion():
    f = [x for x in review(REINICIA) if x.tipo == "revisar"][0]
    assert f.texto(1).startswith("Mira la línea 3") and "?" in f.texto(1)
    assert "CADA vuelta" in f.texto(2)
    for lvl in (1, 2, 3):
        assert "total = 0" not in f.texto(lvl).replace("`total`", "")  # nunca la línea corregida


def test_tutor_offline_responde_con_la_linea_concreta():
    s = T.TutorSession()
    r = T.Tutor(chain=["offline"]).respond("me sale 4 en vez de 6, ¿por qué?", s, code=REINICIA)
    assert "línea 3" in r["respuesta"] and r["revision"]
    assert any(x["tipo"] == "revisar" and x["linea"] == 3 for x in r["revision"])


def test_la_ia_recibe_los_hechos_y_puede_citar_lineas_del_alumno(monkeypatch):
    seen = {}

    def fake(messages, chain=None):
        seen["ctx"] = "\n".join(m["content"] for m in messages)
        return ("Tu idea va bien. Mira `total = 0` en la línea 3: ¿cuántas veces se ejecuta? "
                "No pongas `sum(nums) / len(nums)`.", "groq")

    monkeypatch.setattr(T.llm, "complete", fake)
    r = T.Tutor().respond("¿por qué me sale mal?", T.TutorSession(), code=REINICIA)
    assert "REVISAR (línea 3)" in seen["ctx"] and "3:         total = 0" in seen["ctx"]
    assert "`total = 0`" in r["respuesta"]          # cita su propia línea: se permite
    assert "sum(nums) / len(nums)" not in r["respuesta"]  # una expresión que resuelve: se quita


def test_strip_model_code_respeta_lineas_del_alumno():
    text, n = guards.strip_model_code("Revisa `total = 0` y no uses `sum(x) / len(x)`", allowed=REINICIA)
    assert "`total = 0`" in text and "sum(x)" not in text and n == 1
