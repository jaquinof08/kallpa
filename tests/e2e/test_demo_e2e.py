"""Prueba de punta a punta de la demo en un navegador real (Playwright + Chromium).

Recorre los 4 roles y aprieta cada botón importante, en computadora y en celular. Falla si hay errores de
JavaScript, violaciones de la política de seguridad (CSP), respuestas 5xx o la página se sale de la pantalla.

Se ejecuta solo si hay un servidor de prueba:
    KALLPA_E2E_URL=http://127.0.0.1:8765 KALLPA_E2E_PASSWORD=... pytest tests/e2e -q
"""
from __future__ import annotations

import os

import pytest

BASE = os.getenv("KALLPA_E2E_URL", "").rstrip("/")
PASSWORD = os.getenv("KALLPA_E2E_PASSWORD", "")
pw = pytest.importorskip("playwright.sync_api") if BASE else None
pytestmark = pytest.mark.skipif(not BASE or not PASSWORD, reason="sin servidor E2E (KALLPA_E2E_URL)")

DESKTOP = {"width": 1440, "height": 900}
PHONE = {"width": 390, "height": 844}
CODE_MAL = "def suma_pares(nums):\n    for n in nums:\n        total = 0\n        if n % 2 == 0:\n            total += n\n    return total\n"
CODE_BIEN = "def promedio(notas):\n    total = 0\n    for n in notas:\n        total += n\n    return total / len(notas)\n"


@pytest.fixture(scope="module")
def browser():
    with pw.sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        yield b
        b.close()


@pytest.fixture()
def problems():
    return []


def _page(browser, problems, viewport=DESKTOP):
    ctx = browser.new_context(viewport=viewport, locale="es-PE", timezone_id="America/Lima")
    page = ctx.new_page()
    page.pendientes = set()
    page.on("request", lambda q: page.pendientes.add(q))
    page.on("requestfinished", lambda q: page.pendientes.discard(q))
    page.on("requestfailed", lambda q: page.pendientes.discard(q))
    page.on("pageerror", lambda e: problems.append(f"JS: {e}"))
    page.on("console", lambda m: m.type == "error" and problems.append(f"consola: {m.text}"))
    page.on("response", lambda r: r.status >= 500 and problems.append(f"HTTP {r.status} {r.url}"))
    return page


def _quieta(page, timeout=15000):
    """Espera a que la página termine de pedir datos: en un servidor lento, pulsar antes hace fallar la prueba."""
    import time
    end = time.time() + timeout / 1000
    calma = 0
    while time.time() < end:
        page.wait_for_timeout(50)
        calma = 0 if page.pendientes else calma + 1
        if calma >= 3:
            return
    raise AssertionError(f"peticiones sin terminar: {[q.url for q in page.pendientes]}")


USUARIO, CLAVE, ENTRAR = '.ingreso input[autocomplete="username"]', '.ingreso input[type="password"]', ".ingreso form .boton"


def _entrar(page, usuario, clave):
    page.goto(BASE + "/#/ingresar")
    page.fill(USUARIO, usuario)
    page.fill(CLAVE, clave)
    page.click(ENTRAR)


CASA = {"alumno": "ciclo", "consejero": "consejero", "docente": "curso", "admin": "resultados"}
PANTALLAS = {"alumno1": ["ciclo", "apoyos", "tutor", "defensa", "asistente"], "consejero1": ["consejero"],
             "docente1": ["curso", "tablero"],
             "admin1": ["resultados", "reportes", "consejero", "cuentas", "sistema", "registro"]}


def _login(page, user):
    _entrar(page, user, PASSWORD)
    page.wait_for_selector("main h1")
    _until(page, f"location.hash === '#/{CASA[user.rstrip('0123456789')]}'")
    _quieta(page)


def _ir(page, ruta):
    """Navega con el menú, como lo haría una persona."""
    if page.is_visible(".boton-menu"):
        page.click(".boton-menu")
        page.click(f'#menu a[href="#/{ruta}"]')
    else:
        page.click(f'.enlaces a[href="#/{ruta}"]')
    _until(page, f"location.hash === '#/{ruta}'")
    _quieta(page)


def _salir(page):
    if page.is_visible(".boton-menu"):
        page.click(".boton-menu")
        page.click("#menu .boton")
    else:
        page.click(".cabecera .entrar")
    page.wait_for_selector(USUARIO)


def _until(page, js, timeout=15000):
    """Espera a que una expresión sea verdadera. No usa wait_for_function porque la CSP de la página
    (sin 'unsafe-eval') la bloquea, y queremos probar la página con su CSP real."""
    import time
    end = time.time() + timeout / 1000
    while time.time() < end:
        if page.evaluate(js):
            return
        page.wait_for_timeout(150)
    raise AssertionError(f"no se cumplió: {js}")


RESPUESTAS = ".mensajes .ia:not(.escribiendo)"


def _preguntar(page, texto):
    n = page.locator(RESPUESTAS).count()
    page.fill(".conversacion .texto", texto)
    page.click(".conversacion .enviar")
    return _respuesta(page, n)


def _respuesta(page, antes):
    _until(page, f"document.querySelectorAll('{RESPUESTAS}').length > {antes} && !document.querySelector('.escribiendo')", 20000)
    return page.locator(RESPUESTAS).last.inner_text()


def _no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 1


def test_entrada_y_error_de_contrasena(browser, problems):
    page = _page(browser, problems)
    _entrar(page, "alumno1", "incorrecta-123")
    _until(page, "document.querySelector('.ingreso .error').textContent.length > 0")
    assert "incorrect" in page.inner_text(".ingreso .error").lower()
    _no_overflow(page)
    assert not [p for p in problems if "401" not in p]


def test_una_sola_interfaz_por_cuenta(browser, problems):
    """Entrar con la cuenta y abrir la dirección directamente muestran la misma pantalla, sin muestras aparte."""
    page = _page(browser, problems)
    page.goto(BASE + "/sistema")                       # la dirección de la interfaz anterior
    page.wait_for_selector(USUARIO)
    assert page.url.endswith("/#/ingresar") and not page.locator(".mirar").count()
    page.click('.demo button:has-text("Docente")')
    assert page.input_value(USUARIO) == "docente1"
    assert page.evaluate("document.activeElement.type") == "password"
    for user, rutas in PANTALLAS.items():
        page.context.clear_cookies()
        page.goto(BASE + f"/#/{rutas[-1]}")            # sin sesión: pide ingresar y luego vuelve a esa pantalla
        page.reload()
        page.wait_for_selector(USUARIO)
        page.fill(USUARIO, user)
        page.fill(CLAVE, PASSWORD)
        page.click(ENTRAR)
        page.wait_for_selector(".cabecera")
        _quieta(page)
        assert page.url.endswith(rutas[-1])
        assert user in page.inner_text(".pie")
        assert "tawantin" not in page.content().lower()
    assert not problems


def test_cada_rol_ve_solo_lo_suyo(browser, problems):
    page = _page(browser, problems)
    _login(page, "alumno1")
    page.goto(BASE + "/#/consejero")
    _until(page, "document.querySelector('main h1').textContent.includes('no es para tu cuenta')")
    assert page.locator(".casos").count() == 0
    page.click("main .boton")
    _until(page, "location.hash === '#/ciclo'")
    assert not problems


def test_alumno_ciclo_tutor_y_defensa(browser, problems):
    page = _page(browser, problems)
    _login(page, "alumno1")
    assert "alumno1" in page.inner_text("h1") and "UA-" in page.inner_text(".entrada")
    _until(page, "/\\d+ de 200/.test(document.querySelector('main aside').textContent)")
    # Un plazo lleva la pregunta al asistente
    page.locator(".filas a", has_text="Ver cómo se pide").first.click()
    _until(page, "location.hash === '#/asistente'")
    assert "semana" in _respuesta(page, 1).lower()

    # Tutor: escalera de 5 pasos
    _ir(page, "tutor")
    page.wait_for_selector(".cinco")
    for msg, paso in [("Tengo que sumar los números pares de una lista, ¿cómo empiezo?", 1),
                      ("Recibe una lista de enteros y devuelve la suma; si está vacía devuelve 0", 2),
                      ("Prefiero recorrer una sola vez e ir acumulando porque es más claro", 3),
                      ("dame una pista", 4), ("dame un ejemplo", 5)]:
        _preguntar(page, msg)
        assert page.get_attribute(f".cinco li:nth-child({paso})", "aria-current") == "step"
    assert "Por definir" not in page.inner_text(".memoria")
    # La conversación sigue ahí al volver de otra pantalla, y se puede empezar de nuevo
    n = page.locator(RESPUESTAS).count()
    _ir(page, "ciclo")
    _ir(page, "tutor")
    assert page.locator(RESPUESTAS).count() == n
    page.click(".lateral .enlace")
    _until(page, f"document.querySelectorAll('{RESPUESTAS}').length === 1")

    # Revisión de código y clic en un hallazgo
    page.get_by_role("tab", name="Revisar mi código").click()
    page.fill(".editor textarea", CODE_MAL)
    page.click(".revisor .boton")
    page.wait_for_selector(".hallazgos .mira")
    page.locator(".hallazgos .mira button").first.click()
    assert page.inner_text(".editor .marca") == "3"

    # Defiende tu código: preguntas tipificadas y veredicto
    page.fill(".editor textarea", CODE_BIEN)
    page.click('.revisor a[href="#/defensa"]')
    page.wait_for_selector(".defensa form")
    assert "promedio" in page.input_value(".editor textarea")
    page.fill(".defensa input", "Lab 4, promedio")
    page.click(".defensa .boton")
    page.wait_for_selector(".pregunta")
    assert page.locator(".pregunta .etiqueta").nth(1).inner_text() == "Caso borde"
    for i, a in enumerate(["Empieza en 0 porque es el neutro de la suma y así no altero el total",
                           "Si notas está vacía len es cero y da ZeroDivisionError, debería devolver 0 o avisar",
                           "Recorre una sola vez la lista, con un millón tarda proporcional al tamaño"]):
        page.locator(".pregunta textarea").nth(i).fill(a)
    page.get_by_role("button", name="Enviar mis respuestas").click()
    page.wait_for_selector(".pregunta .nivel")
    assert "Entiendes tu código" in page.inner_text("h1")

    # Pedir ayuda llega al consejero
    _ir(page, "asistente")
    _preguntar(page, "Quiero dejar la universidad")
    assert "consejero" in _preguntar(page, "sí").lower()
    _salir(page)
    # Al salir no queda el código ni la conversación para quien use después el equipo
    _entrar(page, "alumno2", PASSWORD)
    _until(page, "location.hash === '#/ciclo' && document.querySelector('main h1').textContent.includes('alumno2')")
    _ir(page, "asistente")
    assert page.locator(RESPUESTAS).count() == 1
    assert not problems


def test_alumno_pide_un_apoyo_y_el_consejero_lo_atiende(browser, problems):
    alumno = _page(browser, problems)
    _login(alumno, "alumno3")
    codigo = __import__("re").search(r"UA-\d+", alumno.inner_text(".entrada")).group()
    _ir(alumno, "apoyos")
    alumno.get_by_role("button", name="Pedir mentoría").click()
    alumno.wait_for_selector(".pedido")
    alumno.get_by_role("button", name="Pedir microayuda").click()
    _until(alumno, "document.querySelectorAll('.pedido').length === 2")
    alumno.get_by_role("button", name="Cancelar Microayuda").click()
    _until(alumno, "document.querySelectorAll('.pedido').length === 1")

    consejero = _page(browser, problems)
    _login(consejero, "consejero1")
    if consejero.locator(".hablar > .enlace").count():
        consejero.click(".hablar > .enlace")
    pide = consejero.locator(".hablar li", has_text=codigo)
    pide = pide.filter(has_text="mentoría")
    assert pide.count() == 1 and not consejero.locator(".hablar li", has_text="microayuda").count()
    pide.get_by_role("button").click()
    pide.wait_for(state="detached")

    _ir(alumno, "ciclo")   # ya atendido, deja de figurar como pendiente
    alumno.get_by_role("tab", name="Mis pedidos").click()
    assert "No tienes pedidos" in alumno.inner_text("main")
    assert not problems


def test_buscador(browser, problems):
    """Ctrl+K abre el buscador: Enter abre la pantalla, Esc cierra, y una frase se puede preguntar al tutor."""
    page = _page(browser, problems)
    _login(page, "alumno1")
    page.keyboard.press("Control+k")
    page.wait_for_selector(".buscador[open]")
    page.keyboard.type("defensa")
    page.keyboard.press("Enter")
    _until(page, "location.hash === '#/defensa' && !document.querySelector('.buscador[open]')")
    page.keyboard.press("Control+k")
    page.keyboard.press("Escape")
    _until(page, "!document.querySelector('.buscador[open]')")
    page.keyboard.press("Control+k")
    page.keyboard.type("como recorro una lista")
    page.keyboard.press("Enter")
    _until(page, "location.hash === '#/tutor'")
    _respuesta(page, 1)
    assert "recorro" in page.locator(".mensajes .yo").last.inner_text()
    assert not problems


def test_consejero_aprueba_deshace_filtra_y_ve_mas(browser, problems):
    page = _page(browser, problems)
    _login(page, "consejero1")
    page.wait_for_selector(".casos li")
    assert page.locator(".caja dl div").count() >= 1
    ids = "[...document.querySelectorAll('.casos small')].map(e => e.textContent)"
    antes = page.evaluate(ids)
    primero = page.locator(".casos li").first
    primero.locator("details summary").click()
    assert "Riesgo estimado" in primero.inner_text()
    primero.locator(".apunte input").fill("Nota de la prueba")
    primero.get_by_role("button", name="Aprobar").click()
    _until(page, "document.querySelector('.aviso').textContent.includes('Aprobaste')")
    assert antes[0] not in page.evaluate(ids)
    page.locator(".mas").click()                       # ver más no salta a nadie tras una decisión
    _until(page, f"document.querySelectorAll('.casos li').length > {len(antes)}")
    vistos = page.evaluate(ids)
    assert len(vistos) == len(set(vistos)) == 2 * len(antes) - 1
    page.get_by_role("tab", name="Aprobados").click()
    _until(page, "document.querySelector('.casos')?.textContent.includes('Nota de la prueba')")
    page.locator(".casos li", has_text=antes[0]).get_by_role("button", name="Volver a revisar").click()
    _until(page, "document.querySelector('.aviso').textContent.includes('volvió')")
    page.get_by_role("tab", name="Por revisar").click()
    page.wait_for_selector(".casos li")
    assert page.evaluate(ids)[0] == antes[0]
    page.select_option(".filtros select", "mentoria")
    _quieta(page)
    assert set(page.locator(".propuesta b").all_inner_texts()) == {"Mentoría"}
    assert not problems


def test_docente_sube_material_y_ve_defensas(browser, problems, tmp_path):
    page = _page(browser, problems)
    _login(page, "docente1")
    md = tmp_path / "recursion.md"
    md.write_text("# Semana 9\n\n## Recursión\n\nUna función recursiva se llama a sí misma y necesita un caso base.\n",
                  encoding="utf-8")
    pdf = tmp_path / "silabo.pdf"
    pdf.write_bytes(_pdf_bytes(["Semana 1 Variables\nUna variable guarda un valor en memoria.\n" * 6,
                                "Semana 2 Bucles\nUn bucle for recorre una lista elemento por elemento.\n" * 6]))
    for archivo, titulo, dice in [(md, "Semana 9, recursión", "una sección"), (pdf, "Sílabo E2E", "2 páginas")]:
        page.set_input_files(".soltar input", str(archivo))
        assert archivo.name in page.inner_text(".soltar")
        page.fill('.campos input[maxlength="120"]', titulo)
        page.get_by_role("button", name="Subir material").click()
        _until(page, f"document.querySelector('.campos [role=status]').textContent.includes('{dice}')")
        _quieta(page)
        quitar = page.locator(".material li", has_text=titulo).get_by_role("button")
        quitar.click()
        assert "Sí, quitar" in quitar.inner_text()
        quitar.click()
        _until(page, "document.querySelector('.campos [role=status]').textContent.includes('Quitaste')")
        assert titulo not in page.inner_text(".material")
    if page.locator(".defensas li").count():
        page.locator(".defensas summary").first.click()
        page.wait_for_selector(".defensas pre")
        assert page.locator(".defensas .qa").count() == 3
    _ir(page, "tablero")
    page.wait_for_selector(".barra")
    page.uncheck(".casilla input")
    _quieta(page)
    assert not problems


def test_admin_resultados_sistema_y_registro(browser, problems):
    page = _page(browser, problems)
    _login(page, "admin1")
    if page.locator(".tabla").count():
        assert page.locator(".tabla .mejor").count() == page.locator(".tabla").count()
    else:                                              # instalación nueva, sin evaluar
        assert "evaluate" in page.inner_text("main")
    _ir(page, "sistema")
    assert "Responde en" in page.inner_text("main")
    page.get_by_role("button", name="Actualizar").click()
    _ir(page, "registro")
    page.select_option(".filtros select", "Cuentas")
    assert "Entró" in page.inner_text(".tabla") and "_" not in page.inner_text(".tabla")
    assert not problems


def test_admin_crea_alumno_de_primer_ciclo(browser, problems):
    """El admin crea la cuenta; la persona entra con la clave temporal, crea la suya y está en primer ciclo."""
    import secrets
    user = "web" + secrets.token_hex(3)
    page = _page(browser, problems)
    _login(page, "admin1")
    _ir(page, "cuentas")
    page.fill(".campos input", "Con Espacio")
    page.click(".campos .boton")
    assert "sin espacios" in page.inner_text(".campos .error")
    page.fill(".campos input", user)
    page.click(".campos .boton")
    temp = page.inner_text(".temporal code")
    assert temp.startswith("Kallpa-")
    _quieta(page)
    assert user in page.inner_text(".filas")
    _salir(page)
    page.goto(BASE + "/#/cuentas")                     # Salir cierra la sesión de verdad
    page.reload()
    page.wait_for_selector(USUARIO)

    alumno = _page(browser, problems, PHONE)
    _entrar(alumno, user, temp)
    alumno.wait_for_selector(".clave form")
    alumno.goto(BASE + "/#/tutor")                     # sin contraseña propia no se pasa a otra pantalla
    alumno.wait_for_selector(".clave form")
    campos = alumno.locator(".clave input[type=password]")
    for i, v in enumerate([temp, "Mi-clave-propia-2026", "Mi-clave-propia-2026"]):
        campos.nth(i).fill(v)
    assert alumno.locator(".reglas .ok").count() == 4
    alumno.click(".clave .boton")
    _until(alumno, "document.querySelector('.entrada').textContent.includes('primer ciclo')")
    assert not problems


def test_accesibilidad_basica(browser, problems):
    """Cada control tiene nombre accesible y cada campo su etiqueta."""
    page = _page(browser, problems)
    for user, rutas in PANTALLAS.items():
        page.context.clear_cookies()
        page.goto(BASE)
        page.reload()
        _login(page, user)
        for ruta in rutas:
            _ir(page, ruta)
            bad = page.evaluate("""() => {
              const vis = (e) => e.offsetParent !== null;
              const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.title || '').trim();
              const out = [];
              document.querySelectorAll('button, a[href]').forEach((e) => { if (vis(e) && !name(e)) out.push('sin nombre: ' + e.outerHTML.slice(0, 60)); });
              document.querySelectorAll('input:not([type=hidden]), textarea, select').forEach((e) => {
                if (!vis(e)) return;
                const labelled = e.labels && e.labels.length || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby');
                if (!labelled) out.push('campo sin etiqueta: ' + (e.id || e.name || e.placeholder));
              });
              if (document.querySelectorAll('main h1').length !== 1) out.push('debe haber un solo h1');
              return out; }""")
            assert not bad, f"{user}/{ruta}: {bad}"
        _salir(page)
    assert not problems


@pytest.mark.parametrize("user", list(PANTALLAS))
def test_celular_menu_y_sin_desborde(browser, problems, user):
    page = _page(browser, problems, PHONE)
    page.goto(BASE + "/#/ingresar")
    _no_overflow(page)
    _login(page, user)
    for ruta in PANTALLAS[user]:
        _ir(page, ruta)
        _no_overflow(page)
        small = page.evaluate("""() => [...document.querySelectorAll('main .boton, main select, .cabecera button')]
            .filter(e => e.offsetParent && e.getBoundingClientRect().height < 36)
            .map(e => e.textContent.trim().slice(0, 20))""")
        assert not small, f"botones muy pequeños para el dedo: {small}"
    _salir(page)
    assert not problems


def _pdf_bytes(paginas):
    import sys
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
    from pdf_min import _pdf
    return _pdf(paginas)


def test_admin_reportes_exporta_imagen_datos_y_evidencias(browser, problems, tmp_path):
    import json
    page = _page(browser, problems)
    _login(page, "admin1")
    page.goto(BASE + "/reporte")                       # la dirección anterior lleva a la misma pantalla
    page.wait_for_selector(".graficos li")
    assert page.url.endswith("/#/reportes")

    def bajar(boton, nombre):
        with page.expect_download() as d:
            boton.click()
        d.value.save_as(tmp_path / nombre)
        return tmp_path / nombre

    tarjeta = page.locator(".graficos li").first
    png = bajar(tarjeta.get_by_role("button", name="Imagen"), "g.png")
    assert png.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n" and png.stat().st_size > 5000
    filas = bajar(tarjeta.get_by_role("button", name="Datos"), "g.csv").read_text("utf-8-sig").splitlines()
    assert len(filas) >= 4 and ";" in filas[1]
    assert "Riesgo de los alumnos" in bajar(page.get_by_role("button", name="Todos los datos"), "t.csv").read_text("utf-8-sig")
    assert "evidencias" in json.loads(bajar(page.get_by_role("button", name="Bajar evidencias"), "e.json").read_text("utf-8"))
    assert page.pdf(format="A4")[:5] == b"%PDF-"
    assert not problems


def test_alumno_ve_becas_con_enlace_oficial(browser, problems):
    page = _page(browser, problems)
    _login(page, "alumno1")
    _ir(page, "apoyos")
    page.wait_for_selector(".becas li", state="attached")
    links = page.locator(".becas a")
    assert links.count() >= 1
    for i in range(links.count()):
        href = links.nth(i).get_attribute("href")
        assert href.startswith("https://www.gob.pe/") or href.startswith("https://www.pronabec.gob.pe/")
        assert links.nth(i).get_attribute("rel") == "noopener noreferrer"
    assert "página oficial" in page.inner_text(".becas .nota-prueba")
    _ir(page, "asistente")
    txt = _preguntar(page, "¿A qué becas puedo postular?")
    assert "No aplican a tu caso" in txt and "Beca Permanencia" in txt
    assert not problems


def test_portada(browser, problems):
    for size in (DESKTOP, PHONE):
        page = _page(browser, problems, size)
        page.goto(BASE)
        page.wait_for_selector("h1")
        assert "Encuentra tu fuerza" in page.inner_text("h1")
        _no_overflow(page)
        page.click(".portada .boton")
        page.wait_for_selector(USUARIO)
        _no_overflow(page)
    assert not problems
