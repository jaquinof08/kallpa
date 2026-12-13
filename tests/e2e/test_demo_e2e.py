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


_FOTO = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="10"><rect width="16" height="10" fill="#9aa0b8"/></svg>'


def _page(browser, problems, viewport=DESKTOP):
    ctx = browser.new_context(viewport=viewport, locale="es-PE", timezone_id="America/Lima")
    # Las fotos de la portada vienen de la CDN de Unsplash; en la prueba se responden con una imagen local
    # para que el resultado no dependa de internet.
    ctx.route("https://images.unsplash.com/**", lambda r: r.fulfill(status=200, content_type="image/svg+xml", body=_FOTO))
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


def _login(page, user):
    page.goto(BASE + "/sistema")
    page.click(f'[data-demo="{user}"]')
    assert page.input_value("#lg-user") == user
    page.fill("#lg-pass", PASSWORD)
    page.click("#lg-submit")
    page.wait_for_selector("#app:not(.hidden)")
    _quieta(page)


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


def _wait_bot(page, log, before):
    _until(page, f"document.querySelectorAll('#{log} .msg.bot:not(:has(.typing))').length > {before}", 20000)
    return page.locator(f"#{log} .msg.bot").last.inner_text()


def _no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 1


def test_entrada_y_error_de_contrasena(browser, problems):
    page = _page(browser, problems)
    page.goto(BASE + "/sistema")
    page.fill("#lg-user", "alumno1")
    page.fill("#lg-pass", "incorrecta-123")
    page.click("#lg-submit")
    _until(page, "document.getElementById('lg-error').textContent.length > 0")
    assert "incorrect" in page.inner_text("#lg-error").lower()
    _no_overflow(page)
    assert not [p for p in problems if "401" not in p]


def test_alumno_universidad_tutor_y_defensa(browser, problems):
    page = _page(browser, problems)
    _login(page, "alumno1")
    # Mi universidad: avance, sugerencias y asistente
    page.wait_for_selector("#sec-uni:not(.hidden)")
    _until(page, "/\\d/.test(document.getElementById('al-pct').textContent)")
    n = page.locator("#chat-log .msg.bot").count()
    page.click('[data-ask="¿Hasta cuándo puedo retirarme de un curso?"]')
    assert "semana" in _wait_bot(page, "chat-log", n).lower()

    # Tutor: escalera de 5 pasos
    page.click('#rail [data-go="tutor"]')
    _quieta(page)
    page.wait_for_selector("#sec-tutor:not(.hidden)")
    page.wait_for_selector("#tutor-log .msg.bot")  # el saludo llega después de los cursos: no contarlo como respuesta
    for msg, paso in [("Tengo que sumar los números pares de una lista, ¿cómo empiezo?", "1"),
                      ("Recibe una lista de enteros y devuelve la suma; si está vacía devuelve 0", "2"),
                      ("Prefiero recorrer una sola vez e ir acumulando porque es más claro", "3"),
                      ("dame una pista", "4"), ("dame un ejemplo", "5")]:
        n = page.locator("#tutor-log .msg.bot").count()
        page.fill("#tutor-msg", msg)
        page.click("#tutor-form button[type=submit]")
        _wait_bot(page, "tutor-log", n)
        assert page.get_attribute(f'#ladder li[data-step="{paso}"]', "aria-current") == "step"
    assert page.inner_text("#mem-silabo") != "—"

    # Revisión de código «aquí sí, por aquí no» y clic en un hallazgo
    page.fill("#tutor-code", CODE_MAL)
    n = page.locator("#tutor-log .msg.bot").count()
    page.click("#tutor-review")
    text = _wait_bot(page, "tutor-log", n)
    assert "línea 3" in text.lower()
    page.locator("#tutor-findings .finding.warn").first.click()
    sel = page.evaluate("(() => { const t = document.getElementById('tutor-code'); return t.value.slice(t.selectionStart, t.selectionEnd); })()")
    assert "total = 0" in sel

    # Defiende tu código: preguntas tipificadas y veredicto
    page.fill("#tutor-code", CODE_BIEN)
    page.click("#go-defensa")
    page.wait_for_selector("#sec-defensa:not(.hidden)")
    _quieta(page)
    page.fill("#df-ejercicio", "Lab 4 – promedio")
    assert "promedio" in page.input_value("#df-codigo")
    page.click("#df-go")
    page.wait_for_selector("#df-questions .qcard")
    assert page.locator("#df-questions .qtype").nth(1).inner_text().endswith("Caso borde")
    answers = ["Empieza en 0 porque es el neutro de la suma y así no altero el total",
               "Si notas está vacía len es cero y da ZeroDivisionError, debería devolver 0 o avisar",
               "Recorre una sola vez la lista, con un millón tarda proporcional al tamaño"]
    for i, a in enumerate(answers):
        page.fill(f"#df-a{i}", a)
    page.get_by_role("button", name="Enviar respuestas").click()
    page.wait_for_selector("#df-questions .verdict")
    assert "terminado" in page.get_attribute("#df-questions .verdict", "class")

    # Retención: pedir ayuda llega al consejero
    page.click('#rail [data-go="uni"]')
    _quieta(page)
    n = page.locator("#chat-log .msg.bot").count()
    page.fill("#chat-msg", "Quiero dejar la universidad")
    page.click("#chat-form button[type=submit]")
    _wait_bot(page, "chat-log", n)
    n = page.locator("#chat-log .msg.bot").count()
    page.fill("#chat-msg", "sí")
    page.click("#chat-form button[type=submit]")
    assert "consejero" in _wait_bot(page, "chat-log", n).lower()
    page.click("#logout")
    page.wait_for_selector("#view-login:not(.hidden)")
    assert not problems


def test_paleta_de_comandos(browser, problems):
    """⌘K / Ctrl+K abre la paleta: navegar con flechas, Enter ejecuta y Esc cierra devolviendo el foco."""
    page = _page(browser, problems)
    _login(page, "alumno1")
    page.wait_for_selector("#sec-uni:not(.hidden)")
    page.keyboard.press("Control+k")
    page.wait_for_selector("#palette:not(.hidden)")
    page.keyboard.type("defiende")
    page.keyboard.press("Enter")
    page.wait_for_selector("#sec-defensa:not(.hidden)")
    assert page.is_hidden("#palette")
    page.click("#open-palette")
    page.keyboard.type("bucles")
    assert page.locator("#pal-list .pal-item").count() >= 1
    page.keyboard.press("Escape")
    assert page.is_hidden("#palette")
    page.keyboard.press("Control+k")
    n = page.locator("#tutor-log .msg.bot").count()
    page.keyboard.type("como recorro una lista")
    page.keyboard.press("Enter")          # primera opción con texto: enviarlo al tutor
    page.wait_for_selector("#sec-tutor:not(.hidden)")
    _wait_bot(page, "tutor-log", n)
    _until(page, "[...document.querySelectorAll('#tutor-log .msg.user')].some(m => m.textContent.includes('recorro'))")
    assert not problems


def test_consejero_aprueba_deshace_y_atiende(browser, problems):
    page = _page(browser, problems)
    _login(page, "consejero1")
    page.wait_for_selector("#cs-cases .crow")
    assert page.locator("#bg-bar span").count() >= 1
    first = page.locator("#cs-cases .crow").first
    first.locator(".crow-sum").click()            # abre la fila con sus motivos
    page.wait_for_selector("#cs-cases .crow.open .crow-detail")
    first.get_by_role("button", name="Aprobar").click()
    page.wait_for_selector("#cs-cases .crow.decided")
    page.locator("#cs-cases .crow.decided").first.get_by_role("button", name="Deshacer").click()
    _until(page, "!document.querySelector('#cs-cases .crow.decided')")
    # Con el teclado, como en Linear: bajar, aprobar con A y deshacer con Z.
    page.locator("#cs-cases .crow").first.focus()
    page.keyboard.press("ArrowDown")
    page.keyboard.press("a")
    page.wait_for_selector("#cs-cases .crow.decided")
    page.keyboard.press("z")
    _until(page, "!document.querySelector('#cs-cases .crow.decided')")
    page.select_option("#cs-apoyo", "mentoria")
    _until(page, "[...document.querySelectorAll('#cs-cases .support-name')].every(e => /Mentor/.test(e.textContent))")
    page.click('[data-estado="aprobado"]')
    _until(page, "document.querySelector('[data-estado=aprobado]').getAttribute('aria-pressed') === 'true'")
    page.click('[data-estado="propuesto"]')
    der = page.locator("#cs-der-list .der")
    if der.count():
        der.first.get_by_role("button", name="Marcar atendida").click()
        page.wait_for_selector("#cs-der-list .ok")
    assert not problems


def test_docente_sube_material_y_ve_defensas(browser, problems, tmp_path):
    page = _page(browser, problems)
    _login(page, "docente1")
    page.wait_for_selector("#sec-curso:not(.hidden)")
    md = tmp_path / "recursion.md"
    md.write_text("# Semana 9\n\n## Recursión\n\nUna función recursiva se llama a sí misma y necesita un caso base.\n",
                  encoding="utf-8")
    page.fill("#dc-titulo", "Semana 9 – Recursión")
    page.set_input_files("#dc-archivo", str(md))
    assert page.inner_text("#dc-archivo-nombre") == "recursion.md"
    page.click("#dc-subir")
    _until(page, "document.getElementById('dc-msg').textContent.includes('1 sección')")
    q = page.locator("#dc-materiales .linkbtn").first
    q.click()
    assert q.inner_text() == "¿Quitar?"
    q.click()
    _until(page, "document.getElementById('toast').textContent.includes('quitado')")
    _quieta(page)  # la lista se vuelve a cargar al quitar el material
    if page.locator("#dc-defensas .linkbtn").count():
        page.locator("#dc-defensas .linkbtn").first.click()
        page.wait_for_selector("#dc-defensa:not(.hidden) pre")
    page.click('#rail [data-go="tablero"]')
    _quieta(page)
    page.wait_for_selector("#dc-bars .bar")
    page.uncheck("#dc-ejemplos")
    page.wait_for_timeout(600)
    assert not problems


def test_admin_evaluacion_y_auditoria(browser, problems):
    page = _page(browser, problems)
    _login(page, "admin1")
    page.wait_for_selector("#ad-eval table, #ad-eval p")          # tabla, o aviso si aún no se evaluó
    if page.locator("#ad-eval table").count():
        assert page.locator("#ad-eval tr.best").count() == 1
    else:
        assert "evaluate" in page.inner_text("#ad-eval")
    page.click('#rail [data-go="sistema"]')
    _quieta(page)
    page.wait_for_selector("#sis-stats .stat")
    assert "OK" in page.inner_text("#sis-stats")
    page.click("#sis-refresh")
    page.click('#rail [data-go="audit"]')
    _quieta(page)
    page.wait_for_selector("#ad-audit li")
    assert not problems


def test_admin_crea_alumno_y_primera_entrada(browser, problems):
    """El admin crea un alumno nuevo; la persona entra con la clave temporal y debe crear la suya."""
    import secrets
    user = "e2e" + secrets.token_hex(3)
    page = _page(browser, problems)
    _login(page, "admin1")
    page.click('#rail [data-go="usuarios"]')
    _quieta(page)
    page.wait_for_selector("#usu-lista li")
    page.fill("#usu-user", user)
    page.click("#usu-crear")
    page.wait_for_selector("#usu-clave:not(.hidden) code")
    _quieta(page)
    temp = page.inner_text("#usu-clave code").strip()
    assert temp.startswith("Kallpa-") and user in page.inner_text("#usu-lista")
    page.click("#logout")
    page.wait_for_selector("#view-login:not(.hidden)")
    page.fill("#lg-user", user)
    page.fill("#lg-pass", temp)
    page.click("#lg-submit")
    page.wait_for_selector("#view-clave:not(.hidden)")
    assert page.is_hidden("#app")
    page.fill("#ck-actual", temp)
    page.fill("#ck-nueva", "Mi-clave-propia-2026")
    page.fill("#ck-repite", "Mi-clave-propia-2026")
    assert page.locator("#ck-reglas li.ok").count() == 3
    page.click("#ck-submit")
    page.wait_for_selector("#sec-uni:not(.hidden)")
    _until(page, "document.getElementById('al-info').textContent.includes('ciclo 1')")  # llega de la API
    assert not problems


def test_accesibilidad_basica(browser, problems):
    """Cada control tiene nombre accesible, cada campo su etiqueta y los títulos no saltan niveles."""
    page = _page(browser, problems)
    for user in ["alumno1", "consejero1", "docente1", "admin1"]:
        page.context.clear_cookies()
        _login(page, user)
        for sec in page.evaluate("[...document.querySelectorAll('#rail [data-go]')].map(b => b.dataset.go)"):
            page.click(f'#rail [data-go="{sec}"]')
            _quieta(page)
            page.wait_for_timeout(700)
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
              return out; }""")
            assert not bad, f"{user}/{sec}: {bad}"
        page.click("#logout")
        page.wait_for_selector("#view-login:not(.hidden)")
    assert not problems


@pytest.mark.parametrize("user,secs", [("alumno1", ["uni", "tutor", "defensa"]), ("consejero1", ["casos"]),
                                       ("docente1", ["curso", "tablero"]), ("admin1", ["eval", "audit", "usuarios", "reportes"])])
def test_celular_menu_inferior_y_sin_desborde(browser, problems, user, secs):
    page = _page(browser, problems, PHONE)
    page.goto(BASE + "/sistema")
    _no_overflow(page)
    _login(page, user)
    assert page.is_visible("#bottomnav") and not page.is_visible("#rail")
    for s in secs:
        page.click(f'#bottomnav [data-go="{s}"]')
        _quieta(page)
        page.wait_for_selector(f"#sec-{s}:not(.hidden)")
        page.wait_for_timeout(500)
        _no_overflow(page)
        small = page.evaluate("""() => [...document.querySelectorAll('#app button:not(.finding), #app a, #app select')]
            .filter(e => e.offsetParent && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 36)
            .map(e => e.textContent.trim().slice(0, 20))""")
        assert not small, f"botones muy pequeños para el dedo: {small}"
    assert not problems


# ---------- Portada institucional, reportes exportables, PDF del docente y becas ----------

def _pdf_bytes(paginas):
    import sys
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
    from pdf_min import _pdf
    return _pdf(paginas)


def test_portada_accesos_eligen_el_rol(browser, problems):
    page = _page(browser, problems)
    page.goto(BASE + "/sistema")
    assert "ficticia" in page.inner_text(".ut-util").lower() and "ficticios" in page.inner_text(".ut-notice").lower()
    assert page.locator(".ut-tile").count() == 4
    page.click('.ut-tile[data-pick="docente1"]')
    assert page.input_value("#lg-user") == "docente1"
    _until(page, "document.activeElement && document.activeElement.id === 'lg-pass'")
    _no_overflow(page)
    assert not problems


def test_admin_reportes_exporta_png_csv_excel_y_pdf(browser, problems, tmp_path):
    page = _page(browser, problems)
    page.context.set_default_timeout(20000)
    _login(page, "admin1")
    page.click('#rail [data-go="reportes"]')
    _quieta(page)
    page.wait_for_selector("#rp-grid .rep-card svg")
    # Siempre hay gráficos de datos vivos (2); con la evaluación ya corrida aparecen además los de resultados medidos.
    assert page.locator("#rp-grid .rep-card").count() >= 2
    card = page.locator("#rp-grid .rep-card").first
    with page.expect_download() as d:
        card.get_by_role("button", name="PNG").click()
    png = tmp_path / "g.png"
    d.value.save_as(png)
    assert png.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n" and png.stat().st_size > 5000
    with page.expect_download() as d:
        card.get_by_role("button", name="CSV").click()
    csv = tmp_path / "g.csv"
    d.value.save_as(csv)
    filas = csv.read_text("utf-8-sig").splitlines()
    assert len(filas) >= 2 and "," in filas[0]  # encabezado + al menos una fila de datos
    with page.expect_download() as d:
        page.click("#rp-xls")
    xl = tmp_path / "datos.xlsx"
    d.value.save_as(xl)
    import zipfile
    z = zipfile.ZipFile(xl)
    assert z.testzip() is None and "xl/workbook.xml" in z.namelist()
    with page.expect_download() as d:
        page.click("#rp-json")
    js = tmp_path / "ev.json"
    d.value.save_as(js)
    import json
    assert "evidencias" in json.loads(js.read_text("utf-8"))
    # Reporte imprimible: se abre con la sesión y tiene los mismos gráficos
    rep = page.context.new_page()
    rep.goto(BASE + "/reporte")
    rep.wait_for_selector("#rp-grid .rep-card svg")
    assert not rep.is_disabled("#rp-print")
    assert rep.locator("#rp-kpis .rp-kpi").count() == 4
    pdf = rep.pdf(format="A4")
    assert pdf[:5] == b"%PDF-"
    assert not problems


def test_reporte_sin_sesion_pide_ingresar(browser, problems):
    page = _page(browser, problems)
    page.goto(BASE + "/reporte")
    page.wait_for_selector("#rp-error:not(.hidden)")
    assert "administrador" in page.inner_text("#rp-error")
    assert not [p for p in problems if "401" not in p]


def test_docente_sube_pdf_desde_la_pantalla(browser, problems, tmp_path):
    page = _page(browser, problems)
    _login(page, "docente1")
    page.wait_for_selector("#sec-curso:not(.hidden)")
    f = tmp_path / "silabo.pdf"
    f.write_bytes(_pdf_bytes(["Semana 1 Variables\nUna variable guarda un valor en memoria.\n" * 6,
                              "Semana 2 Bucles\nUn bucle for recorre una lista elemento por elemento.\n" * 6]))
    page.fill("#dc-titulo", "Sílabo E2E")
    page.set_input_files("#dc-archivo", str(f))
    page.click("#dc-subir")
    _until(page, "document.getElementById('dc-msg').textContent.includes('2 páginas')")
    item = page.locator("#dc-materiales li", has_text="Sílabo E2E").locator(".linkbtn")
    item.click()
    item.click()
    _until(page, "document.getElementById('toast').textContent.includes('quitado')")
    assert not problems


def test_alumno_ve_becas_con_enlace_oficial(browser, problems):
    page = _page(browser, problems)
    _login(page, "alumno1")
    page.wait_for_selector("#al-becas li")
    links = page.locator("#al-becas a")
    for i in range(links.count()):
        href = links.nth(i).get_attribute("href")
        assert href.startswith("https://www.gob.pe/") or href.startswith("https://www.pronabec.gob.pe/")
        assert links.nth(i).get_attribute("rel") == "noopener noreferrer"
    assert "página oficial" in page.inner_text("#al-becas-nota")
    n = page.locator("#chat-log .msg.bot").count()
    page.click('[data-ask="¿A qué becas puedo postular?"]')
    txt = _wait_bot(page, "chat-log", n)
    assert "No aplican a tu caso" in txt and "Beca Permanencia" in txt
    assert not problems


def test_web_nueva_en_el_inicio(browser, problems):
    for size in (None, PHONE):
        page = _page(browser, problems, size) if size else _page(browser, problems)
        page.goto(BASE)
        page.wait_for_selector("h1")
        assert "Encuentra tu fuerza" in page.inner_text("h1")
        _no_overflow(page)
        page.goto(BASE + "/#/ingresar")
        page.wait_for_selector(".mirar a")
        _no_overflow(page)
    assert not problems


def test_web_nueva_crea_alumno_de_primer_ciclo(browser, problems):
    """Desde la web nueva: el admin crea la cuenta y el alumno entra con ella, cambia la clave y está en ciclo 1."""
    import secrets
    user = "web" + secrets.token_hex(3)

    def entrar(page, usuario, clave):
        page.goto(BASE + "/#/ingresar")
        page.fill('input[autocomplete="username"]', usuario)
        page.fill('input[type="password"]', clave)
        page.click(".ingreso form button")

    page = _page(browser, problems)
    page.goto(BASE + "/#/cuentas")
    page.wait_for_selector(".permiso")   # sin sesión no se puede crear nada
    page.click(".cabecera .entrar")      # y Salir funciona aunque no haya sesión
    page.wait_for_selector(".mirar a")
    entrar(page, "admin1", PASSWORD)
    page.wait_for_selector(".campos option >> nth=4", state="attached")
    page.fill(".campos input", "Con Espacio")
    page.click(".campos .boton")
    assert "sin espacios" in page.inner_text(".campos .error")
    page.fill(".campos input", user)
    page.click(".campos .boton")
    temp = page.inner_text(".temporal code")
    assert temp.startswith("Kallpa-")
    _quieta(page)
    assert user in page.inner_text(".filas")
    page.click(".cabecera .entrar")   # Salir cierra la sesión de verdad
    page.wait_for_selector(".mirar a")
    page.goto(BASE + "/#/cuentas")
    page.wait_for_selector(".permiso")

    alumno = _page(browser, problems, PHONE)
    entrar(alumno, user, temp)
    alumno.wait_for_selector("#view-clave:not(.hidden)")
    alumno.fill("#ck-actual", temp)
    alumno.fill("#ck-nueva", "Mi-clave-propia-2026")
    alumno.fill("#ck-repite", "Mi-clave-propia-2026")
    alumno.click("#ck-submit")
    _until(alumno, "document.getElementById('al-info').textContent.includes('ciclo 1')")
    assert not problems
