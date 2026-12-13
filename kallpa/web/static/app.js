"use strict";
// KALLPA · interfaz. Seguridad: todo el texto se inserta con textContent o creando elementos
// (nunca innerHTML) y los estilos dinámicos usan el CSSOM (permitido por la CSP estricta).

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
};
const SVG_NS = "http://www.w3.org/2000/svg";
function icon(paths) {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("viewBox", "0 0 18 18"); s.setAttribute("aria-hidden", "true");
  paths.forEach((d) => { const p = document.createElementNS(SVG_NS, "path"); p.setAttribute("d", d); s.append(p); });
  return s;
}
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

async function api(path, options = {}) {
  const opts = { credentials: "same-origin", headers: { "X-KALLPA": "1" }, ...options };
  if (opts.body && typeof opts.body !== "string") {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.body);
  }
  let res;
  try { res = await fetch(path, opts); }
  catch (_) { throw Object.assign(new Error("Sin conexión con el servidor. Revisa tu internet e inténtalo otra vez."), { status: 0 }); }
  let data = null;
  try { data = await res.json(); } catch (_) { data = null; }
  if (!res.ok) {
    const detail = data && data.detail;
    const msg = typeof detail === "string" ? detail : "No se pudo completar la acción.";
    throw Object.assign(new Error(msg), { status: res.status });
  }
  return data;
}

// Botón con estado de carga (evita doble clic y muestra que algo pasa).
async function busy(btn, fn) {
  if (!btn || btn.disabled) return;
  btn.disabled = true; btn.classList.add("loading"); btn.setAttribute("aria-busy", "true");
  try { return await fn(); }
  finally { btn.disabled = false; btn.classList.remove("loading"); btn.removeAttribute("aria-busy"); }
}
let toastTimer = null;
function toast(text) {
  const t = $("toast"); t.textContent = text; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

// Formato seguro: **negrita**, `código` y bloques ``` sin innerHTML.
function inline(parent, text) {
  const re = /(\*\*[^*]+\*\*|`[^`\n]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parent.append(document.createTextNode(text.slice(last, m.index)));
    const tok = m[0];
    parent.append(tok.startsWith("**") ? el("strong", "", tok.slice(2, -2)) : el("code", "", tok.slice(1, -1)));
    last = m.index + tok.length;
  }
  if (last < text.length) parent.append(document.createTextNode(text.slice(last)));
}
function renderText(container, text) {
  String(text || "").split(/```[^\n]*\n?/).forEach((part, i) => {
    if (i % 2 === 1) { container.append(el("pre", "", part.replace(/\n$/, ""))); return; }
    part.split(/\n{2,}/).forEach((para) => {
      const p = para.replace(/^\n+|\n+$/g, "");
      if (!p.trim()) return;
      const node = el("p");
      p.split("\n").forEach((line, j) => { if (j) node.append(el("br")); inline(node, line); });
      container.append(node);
    });
  });
}
const fmtDate = (iso) => new Date(iso).toLocaleString("es-PE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const soles = (n) => "S/ " + Math.round(n || 0).toLocaleString("es-PE");
const pctTxt = (x) => (x === null || x === undefined ? "—" : (100 * x).toFixed(1) + " %");

// ================================== Navegación ==================================
const I = {  // íconos de trazo (18×18)
  home: ["M2 8l7-5 7 5v8H2z"], code: ["M6 5L2 9l4 4", "M12 5l4 4-4 4"], talk: ["M3 3h12v9H8l-4 3v-3H3z"],
  list: ["M3 4h12", "M3 9h12", "M3 14h8"], book: ["M3 3h5a2 2 0 012 2v10a2 2 0 00-2-2H3z", "M15 3h-5"],
  users: ["M6.5 8.5a3 3 0 100-6 3 3 0 000 6z", "M1.5 15.5c.6-2.8 2.6-4.5 5-4.5s4.4 1.7 5 4.5", "M12 3a2.5 2.5 0 010 5", "M13.5 11c1.5.5 2.6 2 3 4"],
  chart: ["M3 15V9", "M8 15V5", "M13 15V2"], shield: ["M9 2l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V4z"], clock: ["M9 2.5a6.5 6.5 0 110 13 6.5 6.5 0 010-13z", "M9 5v4l3 2"],
};
const NAV = {  // [sección, nombre, ícono, nombre corto para la barra inferior del celular]
  alumno: { label: "Alumno", items: [["uni", "Mi universidad", I.home, "Inicio"], ["tutor", "Tutor de Programación", I.code, "Tutor"],
    ["defensa", "Defiende tu código", I.talk, "Defensa"]] },
  consejero: { label: "Consejería", items: [["casos", "Casos y apoyos", I.list, "Casos"]] },
  docente: { label: "Docente", items: [["curso", "Mi curso", I.book, "Curso"], ["tablero", "Tablero del curso", I.chart, "Tablero"]] },
  admin: { label: "Administración", items: [["eval", "Evaluación", I.chart, "Evaluación"], ["sistema", "Estado del sistema", I.clock, "Sistema"],
    ["audit", "Auditoría", I.shield, "Auditoría"], ["usuarios", "Usuarios", I.users, "Usuarios"], ["reportes", "Reportes", I.chart, "Reportes"], ["casos", "Casos y apoyos", I.list, "Casos"]] },
};
const ROLE_NAME = { alumno: "Alumno", consejero: "Consejería · Ingeniería", docente: "Docente", admin: "Administración" };
const SHORTCUT = { reportes: "G R", usuarios: "G P", uni: "G U", tutor: "G T", defensa: "⌘D", casos: "G C", curso: "G M", tablero: "G B", eval: "G E", sistema: "G S", audit: "G A" };
const FOOT = { alumno: "El tutor nunca te da la solución completa: te guía hasta que la encuentres.",
  consejero: "Cada decisión queda registrada en la auditoría.", docente: "Solo ves datos agregados de tu curso.",
  admin: "Los alumnos aparecen con un código, nunca con su nombre." };
const state = { role: null, section: null, loaded: new Set(), user: null };

function buildNav(role) {
  const conf = NAV[role];
  const rail = $("rail-items"); const bottom = $("bottomnav");
  rail.replaceChildren(); bottom.replaceChildren();
  conf.items.forEach(([id, label, paths, short]) => {
    [rail, bottom].forEach((parent) => {
      const b = el("button", "nav-btn"); b.type = "button"; b.dataset.go = id;
      b.append(icon(paths), el("span", "lbl", parent === bottom ? short : label));
      if (parent === rail) { b.dataset.tip = label; b.setAttribute("aria-label", label); }
      b.addEventListener("click", () => go(id));
      parent.append(b);
    });
  });
}
function navLabel(id) { const it = state.role && NAV[state.role].items.find(([x]) => x === id); return it ? it[1] : ""; }
async function go(id, opts = {}) {
  document.querySelectorAll(".section").forEach((s) => s.classList.add("hidden"));
  const sec = $("sec-" + id); if (!sec) return;
  sec.classList.remove("hidden");
  if (!REDUCED) { sec.style.animation = "none"; void sec.offsetWidth; sec.style.animation = ""; }
  document.querySelectorAll("[data-go]").forEach((b) => (b.getAttribute("data-go") === id ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  state.section = id;
  $("crumb-sec").textContent = navLabel(id);
  document.title = `${navLabel(id)} · KALLPA`;
  if (!opts.keepScroll) window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
  if (history.replaceState) history.replaceState(null, "", "#" + id);
  if (!state.loaded.has(id) || opts.reload) {
    state.loaded.add(id);
    try { await LOADERS[id](); } catch (e) { toast(e.message); }
  }
  if (opts.focus !== false) $("main").focus({ preventScroll: true });
}

// ================================== Sesión ==================================
async function boot() {
  let me;
  try { me = await api("/api/sesion"); } catch (_) { me = { conectado: false }; }
  if (!me.conectado) {
    $("app").classList.add("hidden"); $("view-clave").classList.add("hidden"); $("view-login").classList.remove("hidden");
    document.title = "KALLPA · Universidad Autónoma del Perú";
    return;
  }
  if (me.debe_cambiar) {   // clave temporal: primero crea su contraseña, nada más
    state.role = null; state.user = me;
    $("view-login").classList.add("hidden"); $("app").classList.add("hidden"); $("view-clave").classList.remove("hidden");
    document.title = "Crea tu contraseña · KALLPA";
    $("ck-actual").focus(); checkRules();
    return;
  }
  $("view-clave").classList.add("hidden");
  state.role = me.role; state.user = me; state.loaded.clear();
  $("view-login").classList.add("hidden"); $("app").classList.remove("hidden");
  $("crumb-role").textContent = ROLE_NAME[me.role] || me.role;
  $("crumb-chip").classList.add("hidden");
  $("me-avatar").textContent = me.username.replace(/\d+$/, "").slice(0, 2).toUpperCase();
  $("me-avatar").title = me.username;
  $("me-name").textContent = me.username;
  $("me-sub").textContent = me.estudiante_id || ROLE_NAME[me.role] || "";
  $("foot-role").textContent = FOOT[me.role] || "";
  $("ai-status").classList.toggle("hidden", me.role !== "alumno");
  $("ai-status").classList.toggle("off", !me.ia);
  $("ai-status-text").textContent = me.ia ? "IA activa · cita tu curso" : "Modo sin IA · guía revisada";
  buildNav(me.role);
  const first = NAV[me.role].items[0][0];
  const wanted = location.hash.slice(1);
  const ok = NAV[me.role].items.some(([id]) => id === wanted);
  await go(ok ? wanted : first, { focus: false });
}

document.querySelectorAll("[data-pick]").forEach((t) => t.addEventListener("click", (ev) => {
  ev.preventDefault();
  const b = document.querySelector(`[data-demo="${t.dataset.pick}"]`);
  if (b) b.click();
  $("ingresar").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
  setTimeout(() => $("lg-pass").focus({ preventScroll: true }), REDUCED ? 0 : 350);
}));
document.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll("[data-demo]").forEach((x) => x.classList.toggle("on", x === b));
  $("lg-user").value = b.dataset.demo; $("lg-pass").focus();
}));
$("login-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  $("lg-error").textContent = "";
  busy($("lg-submit"), async () => {
    try {
      await api("/api/login", { method: "POST", body: { username: $("lg-user").value.trim(), password: $("lg-pass").value } });
      $("lg-pass").value = "";
      await boot();
    } catch (e) { $("lg-error").textContent = e.message; $("lg-pass").select(); }
  });
});
$("logout").addEventListener("click", () => busy($("logout"), async () => {
  try { await api("/api/logout", { method: "POST" }); } catch (_) { /* sesión ya cerrada */ }
  ["chat-log", "tutor-log", "cs-cases"].forEach((id) => $(id).replaceChildren());
  tutorState.step = 0; renderLadder(0); $("lg-pass").value = "";
  history.replaceState(null, "", "/sistema");
  await boot();
}));

// ================================== Primera entrada ==================================
function checkRules() {
  const n = $("ck-nueva").value; const user = (state.user && state.user.username) || "";
  const ok = { len: n.length >= 12, same: n.length > 0 && n === $("ck-repite").value, user: n.length > 0 && !n.toLowerCase().includes(user.toLowerCase()) };
  document.querySelectorAll("#ck-reglas li").forEach((li) => li.classList.toggle("ok", ok[li.dataset.rule]));
  return ok.len && ok.same && ok.user;
}
["ck-nueva", "ck-repite"].forEach((id) => $(id).addEventListener("input", checkRules));
$("clave-form").addEventListener("submit", (ev) => {
  ev.preventDefault(); $("ck-error").textContent = "";
  if (!checkRules()) { $("ck-error").textContent = "Revisa las tres condiciones de la contraseña."; return; }
  busy($("ck-submit"), async () => {
    try {
      await api("/api/cambiar-clave", { method: "POST", body: { actual: $("ck-actual").value, nueva: $("ck-nueva").value } });
      ["ck-actual", "ck-nueva", "ck-repite"].forEach((id) => { $(id).value = ""; });
      toast("Contraseña guardada. ¡Bienvenido a KALLPA!");
      await boot();
    } catch (e) { $("ck-error").textContent = e.message; }
  });
});
$("ck-salir").addEventListener("click", () => busy($("ck-salir"), async () => {
  try { await api("/api/logout", { method: "POST" }); } catch (_) { /* ya cerrada */ }
  ["ck-actual", "ck-nueva", "ck-repite"].forEach((id) => { $(id).value = ""; });
  await boot();
}));

// ================================== Alumno ==================================
const CHECKIN_TEXT = { bien: "Dijiste que vas bien. Si algo cambia, puedes escribir en el chat.",
  ayuda: "Pediste ayuda: una persona de Bienestar revisará tu caso esta semana.",
  hablar: "Pediste hablar con alguien: Bienestar te contactará esta semana." };

async function loadUni() {
  const r = await api("/api/alumno/resumen");
  $("al-info").textContent = `${r.estudiante_id} · ${r.carrera} · ciclo ${r.ciclo}`;
  const pct = Math.round((100 * r.creditos[0]) / r.creditos[1]);
  countUp($("al-pct"), pct);
  requestAnimationFrame(() => { $("al-meter").style.width = pct + "%"; });
  $("al-progress-text").textContent = `${r.creditos[0]} de ${r.creditos[1]} créditos · te faltan ${r.creditos[1] - r.creditos[0]}`;
  $("crumb-chip").textContent = `${r.estudiante_id} · CICLO ${r.ciclo}`; $("crumb-chip").classList.remove("hidden");
  const ul = $("al-pendientes"); ul.replaceChildren();
  if (!r.pendientes.length) ul.append(el("li", "muted", "No tienes pendientes. ¡Sigue así!"));
  r.pendientes.forEach((p) => ul.append(el("li", "", p.mensaje)));
  $("al-checkin").classList.toggle("hidden", !r.checkin_pendiente);
  $("al-checkin-done").classList.toggle("hidden", !r.checkin_respuesta);
  if (r.checkin_respuesta) $("al-checkin-done-text").textContent = CHECKIN_TEXT[r.checkin_respuesta];
  $("al-apoyo").classList.toggle("hidden", !r.apoyo_aprobado);
  if (r.apoyo_aprobado) { $("al-apoyo-nombre").textContent = r.apoyo_aprobado.nombre; $("al-apoyo-texto").textContent = r.apoyo_aprobado.que_es; }
  $("al-bienvenida").classList.toggle("hidden", !r.bienvenida);
  loadBecas().catch(() => { $("al-becas-nota").textContent = "No se pudieron cargar las becas."; });
  if (!$("chat-log").childElementCount) addBot({ respuesta: "Hola, soy el asistente de KALLPA. Pregúntame por un trámite, tu avance o cómo te sientes." });
}
let REPORTE = null;
async function loadReportes() {
  const r = await api("/api/admin/reporte");
  REPORTE = { data: r, graphs: window.KCharts.build(r) };
  const ev = r.evidencias || {};
  const box = $("rp-ev"); box.replaceChildren();
  const items = [["Versión", ev.version], ["Base de datos", ev.base_de_datos && ev.base_de_datos.tipo],
    ["IA", (ev.ia && ev.ia.cadena || []).join(" → ")], ["Pruebas", ev.pruebas ? `${ev.pruebas.internas} internas · ${ev.pruebas.navegador} en navegador` : "—"],
    ["Acciones auditadas (30 días)", Object.values(ev.auditoria_30_dias || {}).reduce((a, b) => a + b, 0)]];
  items.forEach(([k, v]) => { const d = el("div", "rep-ev-item"); d.append(el("span", "muted small", k), el("b", "", String(v ?? "—"))); box.append(d); });
  const grid = $("rp-grid"); grid.replaceChildren();
  if (!REPORTE.graphs.length) grid.append(el("p", "muted", "Aún no hay evaluación guardada. Ejecuta la evaluación para ver los gráficos."));
  REPORTE.graphs.forEach((g) => window.KCharts.card(grid, g));
}
$("rp-xls").addEventListener("click", () => {
  if (!REPORTE) return;
  window.KCharts.toExcel(window.KCharts.excelSheets(REPORTE.data, REPORTE.graphs), "kallpa-reporte-datos");
});
$("rp-json").addEventListener("click", () => {
  if (!REPORTE) return;
  const d = REPORTE.data;
  window.KCharts.toJSON({ generado: d.generado, evidencias: d.evidencias, evaluacion: d.evaluacion }, "kallpa-evidencias-tecnicas");
});
async function loadBecas() {
  const r = await api("/api/alumno/becas");
  const ul = $("al-becas"); ul.replaceChildren();
  r.puedes.forEach((b) => {
    const li = el("li", "beca");
    const top = el("div", "beca-top");
    top.append(el("b", "", b.nombre));
    top.append(el("span", "tag " + (b.origen === "interna" ? "tag-muted" : "tag-ok"), b.origen === "interna" ? "Ejemplo" : "Pronabec"));
    li.append(top, el("p", "small", b.razon));
    if (b.url) {
      const a = el("a", "small link", "Ver requisitos en la página oficial ↗");
      a.href = b.url; a.target = "_blank"; a.rel = "noopener noreferrer"; li.append(a);
    }
    ul.append(li);
  });
  $("al-becas-nota").textContent = `Revisado el ${r.verificado}. Las convocatorias cambian: confirma en la página oficial. `
    + `${r.despues.length} más para después y ${r.no_aplica.length} que no aplican: pregúntale al asistente.`;
}
function countUp(node, to) {
  if (REDUCED) { node.textContent = to; return; }
  const t0 = performance.now(), d = 700;
  const tick = (t) => { const k = Math.min(1, (t - t0) / d); node.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

document.querySelectorAll("[data-checkin]").forEach((b) => b.addEventListener("click", () => busy(b, async () => {
  try {
    const r = await api("/api/alumno/checkin", { method: "POST", body: { respuesta: b.dataset.checkin } });
    $("al-checkin-msg").textContent = r.mensaje;
    document.querySelectorAll("[data-checkin]").forEach((x) => { x.disabled = true; });
    toast("Gracias por responder.");
  } catch (e) { $("al-checkin-msg").textContent = e.message; }
})));

// ---- Mensajes del chat ----
function scrollChat(log) {
  // El asistente tiene su propia caja con scroll; el tutor usa la página entera.
  if (log.scrollHeight > log.clientHeight + 4 && getComputedStyle(log).overflowY !== "visible") { log.scrollTop = log.scrollHeight; return; }
  const last = log.lastElementChild; if (last && !log.closest(".hidden")) last.scrollIntoView({ block: "end", behavior: REDUCED ? "auto" : "smooth" });
}
function addUser(text, code, log = $("chat-log")) {
  const m = el("div", "msg user"); renderText(m, text);
  if (code) m.append(el("pre", "", code));
  log.append(m); scrollChat(log);
}
function typing(log) { const t = el("div", "msg bot"); const d = el("span", "typing"); d.setAttribute("aria-label", "Escribiendo"); d.append(el("i"), el("i"), el("i")); t.append(d); log.append(t); scrollChat(log); return t; }
function findingsList(items, onPick) {
  const ul = el("ul", "findings");
  items.forEach((f) => {
    const li = el("li"); const b = el("button", "finding " + (f.tipo === "bien" ? "ok" : "warn")); b.type = "button";
    b.append(el("span", "ln", "L" + f.linea), el("span", "mk", f.tipo === "bien" ? "✓" : "→"));
    const txt = el("span"); inline(txt, f.texto); b.append(txt);
    b.setAttribute("aria-label", `Línea ${f.linea}: ${f.texto}`);
    if (onPick) b.addEventListener("click", () => onPick(f.linea)); else b.disabled = true;
    li.append(b); ul.append(li);
  });
  return ul;
}
function addBot(r, log = $("chat-log")) {
  const care = r.agente === "bienestar" || r.agente === "retencion";
  const m = el("div", "msg bot" + (care ? " care" : ""));
  if (r.paso) {
    // El paso actual lleva el borde cobre; los anteriores quedan marcados como hechos.
    log.querySelectorAll(".msg.bot.now").forEach((prev) => {
      prev.classList.remove("now");
      const t = prev.querySelector(".step-tag");
      if (t) { t.classList.add("done"); t.textContent = "✓ " + t.dataset.base; }
    });
    const base = `${String(r.nivel).padStart(2, "0")} ${r.paso}`;
    const tag = el("span", "step-tag", base + " · ahora"); tag.dataset.base = base;
    m.classList.add("now"); m.append(tag);
  }
  renderText(m, r.respuesta);
  if (r.aviso_bienestar) m.append(el("div", "notice", `✓ Se avisó a ${r.aviso_a || "Bienestar Universitario"}.`));
  if (r.ir_a_tutor) { const b = el("button", "btn btn-ghost btn-sm", "Ir al Tutor de Programación"); b.type = "button"; b.addEventListener("click", () => go("tutor")); m.append(b); }
  const meta = el("div", "meta");
  (r.fuentes || []).forEach((f) => meta.append(el("span", "tag", "Fuente: " + f.replace(/^\[|\]$/g, ""))));
  if (r.silabo) meta.append(el("span", "tag cu", "Sílabo: " + r.silabo));
  // Transparencia (Ley 31814): se dice si respondió una IA o un texto revisado.
  if (r.proveedor === "groq" || r.proveedor === "ollama") meta.append(el("span", "tag ai", "Respuesta generada con IA"));
  else if (r.proveedor) meta.append(el("span", "tag", "Respuesta automática revisada"));
  if (r.filtros && r.filtros.codigo_quitado) meta.append(el("span", "tag cu", "Se quitó código por seguridad"));
  if (meta.childElementCount) m.append(meta);
  log.append(m); scrollChat(log);
  return m;
}
async function ask(log, form, path, body, before) {
  const btn = form.querySelector("button[type=submit]");
  const t = typing(log);
  await busy(btn, async () => {
    try { const r = await api(path, { method: "POST", body }); t.remove(); if (before) before(r); addBot(r, log); }
    catch (e) { t.remove(); addBot({ respuesta: e.message }, log); }
  });
}
$("chat-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const msg = $("chat-msg").value.trim(); if (!msg) return;
  addUser(msg, ""); $("chat-msg").value = "";
  ask($("chat-log"), $("chat-form"), "/api/chat", { mensaje: msg });
});
document.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => { $("chat-msg").value = b.dataset.ask; $("chat-form").requestSubmit(); }));
[["chat-msg", "chat-form"], ["tutor-msg", "tutor-form"]].forEach(([ta, form]) => $(ta).addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); $(form).requestSubmit(); }
}));

// ---- Tutor ----
const tutorState = { step: 0 };
const STEP_HELP = {
  0: "El tutor empieza por entender el problema contigo. Nunca te dará la solución completa.",
  1: "Paso 1: cuéntale qué datos entran, qué debe salir y qué pasa en un caso especial.",
  2: "Paso 2: compara dos formas de resolverlo y elige una con una razón.",
  3: "Paso 3: una pregunta que apunta a lo que falta. Si pegas tu código, te señala la línea.",
  4: "Paso 4: el concepto del curso que necesitas, con su fuente.",
  5: "Paso 5: un ejemplo parecido con otros datos. Adáptalo tú.",
};
function renderLadder(step) {
  document.querySelectorAll("#ladder li").forEach((li) => {
    const n = Number(li.dataset.step);
    li.classList.toggle("done", n < step); li.classList.toggle("now", n === step);
    if (n === step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
  });
  $("ladder-help").textContent = STEP_HELP[step] || STEP_HELP[0];
}
async function loadCourses(select) {
  const list = await api("/api/cursos");
  const current = select.value;
  select.replaceChildren(...list.map((c) => { const o = el("option", "", `${c.id} · ${c.nombre}`); o.value = c.id; return o; }));
  if (current && list.some((c) => c.id === current)) select.value = current;
  return list;
}
async function loadTutor() {
  await loadCourses($("tu-curso"));
  if (!$("tutor-log").childElementCount) {
    addBot({ respuesta: "Hola, soy tu tutor de programación. Cuéntame qué ejercicio tienes o pega tu código a la derecha: vamos paso a paso." }, $("tutor-log"));
  }
  renderLadder(tutorState.step);
}
function updateMemory(r) {
  if (r.tema && !["fuera_de_tema", "fuera_del_material", "bienestar", "manipulacion"].includes(r.tema)) {
    $("mem-tema").textContent = r.tema; $("tu-tema").textContent = r.tema;
  }
  if (r.silabo) $("mem-silabo").textContent = r.silabo;
  if (r.fuentes && r.fuentes.length) $("mem-fuentes").textContent = r.fuentes.map((f) => f.replace(/^\[|\]$/g, "")).join(" · ");
  if (r.tema === "fuera_del_material") $("mem-fuentes").textContent = "No está en el material: el tutor no inventa.";
}
function selectLine(n) {
  const ta = $("tutor-code"); const lines = ta.value.split("\n");
  let start = 0; for (let i = 0; i < n - 1 && i < lines.length; i++) start += lines[i].length + 1;
  const end = start + (lines[n - 1] || "").length;
  ta.focus(); ta.setSelectionRange(start, end);
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 23; ta.scrollTop = Math.max(0, (n - 3) * lh);
}
function showFindings(items) {
  const box = $("tutor-findings");
  box.replaceChildren(...findingsList(items, selectLine).childNodes);
  box.classList.toggle("hidden", !items.length);
}
function sendTutor(msg, code) {
  const log = $("tutor-log");
  addUser(msg, code, log);
  ask(log, $("tutor-form"), "/api/tutor/chat", { curso_id: $("tu-curso").value, mensaje: msg, codigo: code }, (r) => {
    if (r.nivel && r.paso) { tutorState.step = r.nivel; renderLadder(r.nivel); }
    updateMemory(r);
    if (r.revision) showFindings(r.revision);
  });
}
$("tutor-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const msg = $("tutor-msg").value.trim(); if (!msg) return;
  $("tutor-msg").value = "";
  sendTutor(msg, $("tutor-code").value.trim());
});
document.querySelectorAll("[data-tutor-ask]").forEach((b) => b.addEventListener("click", () => {
  if ($("tutor-form").querySelector("button[type=submit]").disabled) return;
  sendTutor(b.dataset.tutorAsk, $("tutor-code").value.trim());
}));
$("tutor-review").addEventListener("click", () => {
  const code = $("tutor-code").value.trim();
  if (code.length < 5) { toast("Primero pega tu código."); $("tutor-code").focus(); return; }
  sendTutor("Revisa mi código: ¿qué va bien y dónde miro?", code);
});
$("tutor-clear").addEventListener("click", () => { $("tutor-code").value = ""; syncGutter(); showFindings([]); $("tutor-code").focus(); });
function syncGutter() {
  const n = Math.max(1, $("tutor-code").value.split("\n").length);
  $("tutor-gutter").textContent = Array.from({ length: n }, (_, i) => i + 1).join("\n");
  $("tutor-gutter").scrollTop = $("tutor-code").scrollTop;
}
$("tutor-code").addEventListener("input", syncGutter);
$("tutor-code").addEventListener("scroll", () => { $("tutor-gutter").scrollTop = $("tutor-code").scrollTop; });
$("tutor-code").addEventListener("keydown", (ev) => {
  if (ev.key === "Tab" && !ev.shiftKey && !ev.ctrlKey && !ev.altKey) { // sangría de 4 espacios como en un editor
    ev.preventDefault(); const ta = ev.target; const s = ta.selectionStart;
    ta.setRangeText("    ", s, ta.selectionEnd, "end"); syncGutter();
  }
});
$("tu-curso").addEventListener("change", () => {
  $("tutor-log").replaceChildren(); tutorState.step = 0; renderLadder(0);
  ["mem-tema", "mem-silabo", "mem-fuentes"].forEach((id) => { $(id).textContent = "—"; });
  addBot({ respuesta: "Cambiaste de curso: ahora respondo con el material de " + $("tu-curso").selectedOptions[0].textContent + "." }, $("tutor-log"));
});
$("go-defensa").addEventListener("click", (ev) => {
  ev.preventDefault();
  if ($("tutor-code").value.trim() && !$("df-codigo").value.trim()) $("df-codigo").value = $("tutor-code").value;
  go("defensa");
});

// ---- Defiende tu código ----
const NIVEL_TXT = { alta: "entiende bien", media: "entiende en parte", baja: "necesita repasar" };
const ICON_EST = { terminado: "✓", casi: "~", repasar: "!" };
function dsteps(n) { [1, 2, 3].forEach((i) => { const li = $("ds-" + i); li.classList.toggle("on", i === n); li.classList.toggle("done", i < n); }); }
async function loadDefensa() {
  const list = await loadCourses($("df-curso"));
  if ($("tu-curso").value && list.some((c) => c.id === $("tu-curso").value)) $("df-curso").value = $("tu-curso").value;
}
$("df-usar").addEventListener("click", () => {
  const code = $("tutor-code").value.trim();
  if (!code) { toast("El editor del tutor está vacío."); return; }
  $("df-codigo").value = code; toast("Código copiado del tutor.");
});
$("df-go").addEventListener("click", () => {
  $("df-msg").textContent = "";
  const ejercicio = $("df-ejercicio").value.trim(); const codigo = $("df-codigo").value.trim();
  if (ejercicio.length < 3 || codigo.length < 10) { $("df-msg").textContent = "Escribe el nombre del ejercicio y pega tu código."; return; }
  busy($("df-go"), async () => {
    try {
      const r = await api("/api/tutor/defensa", { method: "POST", body: { curso_id: $("df-curso").value, ejercicio, codigo } });
      renderQuestions(r, codigo);
    } catch (e) { $("df-msg").textContent = e.message; }
  });
});
function renderQuestions(r, codigo) {
  const box = $("df-questions"); box.replaceChildren();
  const inputs = r.preguntas.map((q, i) => {
    const card = el("article", "panel qcard"); if (!REDUCED) card.style.animationDelay = (i * 70) + "ms";
    card.append(el("span", "tag cu qtype", `${i + 1} · ${(r.tipos_texto || [])[i] || "Pregunta"}`));
    const qt = el("p", "qtext"); inline(qt, q); card.append(qt);
    const lab = el("label", "sr-only", `Tu respuesta a la pregunta ${i + 1}`); const id = "df-a" + i; lab.htmlFor = id;
    const ta = el("textarea"); ta.id = id; ta.rows = 3; ta.maxLength = 1500; ta.placeholder = "Explícalo con tus palabras…";
    card.append(lab, ta); box.append(card); return { ta, card };
  });
  const row = el("div", "row-end");
  const back = el("button", "btn btn-quiet", "Cambiar mi código"); back.type = "button";
  const send = el("button", "btn btn-primary", "Enviar respuestas"); send.type = "button";
  back.addEventListener("click", () => { box.classList.add("hidden"); $("df-start").classList.remove("hidden"); dsteps(1); });
  send.addEventListener("click", () => {
    $("df-msg").textContent = "";
    if (inputs.some((x) => x.ta.value.trim().length < 3)) { $("df-msg").textContent = "Responde las tres preguntas."; return; }
    busy(send, async () => {
      try {
        const ev2 = await api(`/api/tutor/defensa/${r.id}/respuestas`, { method: "POST", body: { respuestas: inputs.map((x) => x.ta.value) } });
        showVerdict(ev2, inputs, row);
      } catch (e) { $("df-msg").textContent = e.message; }
    });
  });
  row.append(back, send); box.append(row);
  $("df-start").classList.add("hidden"); box.classList.remove("hidden"); dsteps(2);
  inputs[0].ta.focus();
}
function showVerdict(ev2, inputs, row) {
  ev2.evaluacion.forEach((e, i) => {
    const { ta, card } = inputs[i];
    ta.replaceWith(el("p", "answer", ta.value));
    const fb = el("p", "fb"); fb.append(el("span", "lvl " + e.nivel, NIVEL_TXT[e.nivel])); const c = el("span"); inline(c, e.comentario); fb.append(c);
    card.append(fb);
  });
  const est = ev2.estado || (ev2.nivel_global === "alta" ? "terminado" : ev2.nivel_global === "media" ? "casi" : "repasar");
  const v = el("div", "verdict " + est); v.setAttribute("role", "status");
  const txt = el("div"); txt.append(el("h2", "", est === "terminado" ? "Ejercicio terminado" : est === "casi" ? "Casi listo" : "Todavía no"),
    el("p", "small", ev2.mensaje || "Tu docente verá este resumen para ayudarte. No es una nota."));
  v.append(el("span", "vic", ICON_EST[est]), txt);
  $("df-questions").prepend(v);
  row.replaceChildren();
  const again = el("button", "btn btn-ghost", "Defender otro código"); again.type = "button";
  again.addEventListener("click", () => { $("df-questions").classList.add("hidden"); $("df-start").classList.remove("hidden"); $("df-codigo").value = ""; dsteps(1); });
  const tutor = el("button", "btn btn-quiet", "Volver al tutor"); tutor.type = "button"; tutor.addEventListener("click", () => go("tutor"));
  row.append(tutor, again);
  dsteps(3);
  window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
  if (est === "terminado") toast("¡Defensa aprobada!");
}

// ================================== Consejero ==================================
function stat(label, value, accent) { const s = el("div", "stat" + (accent ? " accent" : "")); s.append(el("b", "", value), el("span", "", label)); return s; }
const cs = { estado: "propuesto", apoyo: "todos", desde: 0, undo: null };
const APOYO_CORTO = { microayuda: "Microayuda", mentoria: "Mentoría", bienvenida: "Bienvenida", recordatorio: "Recordatorio", ninguno: "Seguimiento" };
const CHECKIN_LABEL = { pendiente: "esperando respuesta", bien: "dice que va bien", ayuda: "pidió ayuda", hablar: "quiere hablar con alguien", no_aplica: "no aplica" };

function renderStats(res) {
  const g = (k) => res[k] || { casos: 0, soles: 0 };
  $("cs-stats").replaceChildren(
    stat("propuestas por revisar", g("propuesto").casos, true), stat("aprobadas", g("aprobado").casos),
    stat("soles aprobados", soles(g("aprobado").soles)), stat("soles propuestos", soles(g("propuesto").soles)));
  const total = res.presupuesto || 0; const used = g("aprobado").soles + g("propuesto").soles;
  $("bg-used").textContent = total ? `${soles(used)} / ${soles(total)}` : soles(used);
  const bar = $("bg-bar"); bar.replaceChildren(); const legend = $("bg-legend"); legend.replaceChildren();
  Object.entries(res.por_apoyo || {}).sort((a, b) => b[1] - a[1]).forEach(([k, v], i) => {
    const seg = el("span", "c-" + k); seg.style.width = (100 * v / (total || used || 1)).toFixed(2) + "%"; seg.style.animationDelay = (i * 60) + "ms"; bar.append(seg);
    const li = el("li"); li.append(el("i", "c-" + k), document.createTextNode(`${APOYO_CORTO[k] || k} · ${soles(v)}`)); legend.append(li);
  });
  const bulk = $("cs-bulk"); bulk.replaceChildren();
  const n = res.recordatorios_por_aprobar || 0;
  if (cs.estado === "propuesto" && n > 0) {
    const b = el("button", "btn btn-ghost btn-sm", `Aprobar los ${n} recordatorios`); b.type = "button";
    b.addEventListener("click", () => {
      if (!b.dataset.confirm) { b.dataset.confirm = "1"; b.textContent = `¿Seguro? Aprobar ${n} recordatorios`; b.className = "btn btn-primary btn-sm"; return; }
      busy(b, async () => {
        try { const r = await api("/api/consejero/casos/aprobar-recordatorios", { method: "POST" }); toast(`✓ ${r.aprobados} recordatorios aprobados`); await loadCases(cs.estado); }
        catch (e) { toast(e.message); }
      });
    });
    bulk.append(b);
  }
}
async function loadCases(estado = cs.estado, append = false) {
  cs.estado = estado; if (!append) cs.desde = 0;
  document.querySelectorAll("[data-estado]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.estado === estado)));
  const r = await api(`/api/consejero/casos?estado=${encodeURIComponent(estado)}&apoyo=${encodeURIComponent(cs.apoyo)}&limite=30&desde=${cs.desde}`);
  renderStats(r.resumen || {});
  const box = $("cs-cases"); if (!append) box.replaceChildren();
  if (!r.casos.length && !append) box.append(el("p", "muted cs-count", "No hay casos con este filtro."));
  r.casos.forEach((c, i) => { const row = caseRow(c, estado); if (!REDUCED) row.style.animationDelay = Math.min(i, 8) * 30 + "ms"; box.append(row); });
  cs.desde += r.casos.length;
  $("cs-count").textContent = r.total ? `Mostrando ${cs.desde} de ${r.total}. Primero, quienes pidieron ayuda en su check-in.` : "";
  $("cs-more").classList.toggle("hidden", cs.desde >= r.total);
  if (!append) await loadReferrals();
}
$("cs-more").addEventListener("click", () => busy($("cs-more"), () => loadCases(cs.estado, true)));
$("cs-apoyo").addEventListener("change", (e) => { cs.apoyo = e.target.value; loadCases(cs.estado); });
document.querySelectorAll("[data-estado]").forEach((b) => b.addEventListener("click", () => loadCases(b.dataset.estado)));

function caseRow(c, estado) {
  const row = el("article", "crow"); row.tabIndex = 0; row.setAttribute("role", "listitem"); row.dataset.id = c.id;
  const after = Math.max(0, c.riesgo - (c.beneficio_estimado || 0));
  const sum = el("div", "crow-sum");
  const why = el("span", "cwhy"); why.append(document.createTextNode(c.motivos[0] || "Apoyo preventivo"), el("span", "muted", `· ${c.carrera} · ciclo ${c.ciclo}`));
  const sup = el("span", "csup"); sup.append(el("i", "sdot c-" + c.apoyo), el("span", "support-name", c.apoyo_nombre));
  const risk = el("span", "crisk" + (c.riesgo >= 0.25 ? " high" : ""), c.apoyo !== "ninguno" ? `${Math.round(c.riesgo * 100)} → ${Math.round(after * 100)} %` : `${Math.round(c.riesgo * 100)} %`);
  const cid = el("span", "cid", c.estudiante_id);
  sum.append(cid, why, sup, risk, el("span", "ccost", c.apoyo !== "ninguno" ? soles(c.costo_soles) : "—"));
  if (estado !== "propuesto") { cid.append(document.createTextNode(" ")); cid.append(el("span", "state " + estado, estado === "aprobado" ? "✓" : "✕")); }
  sum.addEventListener("click", () => toggleRow(row));
  const det = el("div", "crow-detail");
  const d1 = el("div"); d1.append(el("h4", "", "Motivos"));
  const ul = el("ul"); (c.motivos.length ? c.motivos : ["Sin señales de riesgo: apoyo preventivo de bajo costo."]).forEach((m) => ul.append(el("li", "", m))); d1.append(ul);
  const d2 = el("div"); d2.append(el("h4", "", "No cuenta como riesgo"));
  (c.aclaraciones.length ? c.aclaraciones : ["—"]).forEach((a) => d2.append(el("p", "clar", a === "—" ? a : "✓ " + a)));
  d2.append(el("p", ["ayuda", "hablar"].includes(c.checkin) ? "urgent" : "", "Check-in: " + (CHECKIN_LABEL[c.checkin] || c.checkin)));
  const d3 = el("div"); d3.append(el("h4", "", "Evidencia"));
  if (c.explicacion) d3.append(el("p", "", c.explicacion));
  if (c.referencia) d3.append(el("p", "muted", c.referencia));
  if (c.con_recordatorio) d3.append(el("p", "muted", "+ recordatorio de su trámite pendiente"));
  if ((c.becas_sugeridas || []).length) {
    const bx = el("p", "beca-hint"); bx.append(el("b", "", "Podría postular: "), document.createTextNode(c.becas_sugeridas.join(" · ")));
    d3.append(bx);
  }
  const actions = el("div", "crow-actions");
  if (estado === "propuesto") {
    const nota = el("input"); nota.placeholder = "Nota para la auditoría (opcional)"; nota.maxLength = 500; nota.setAttribute("aria-label", `Nota para ${c.estudiante_id}`);
    const ok = el("button", "btn btn-primary btn-sm"); ok.type = "button"; ok.append(document.createTextNode("Aprobar"), el("span", "kbd kbd-on", "A"));
    const no = el("button", "btn btn-quiet btn-sm"); no.type = "button"; no.append(document.createTextNode("Rechazar"), el("span", "kbd", "R"));
    ok.addEventListener("click", () => decide(c, row, "aprobado", ok, nota.value));
    no.addEventListener("click", () => decide(c, row, "rechazado", no, nota.value));
    actions.append(nota, ok, no);
    row._decide = (d) => decide(c, row, d, d === "aprobado" ? ok : no, nota.value);
  } else {
    actions.append(el("p", "muted small", `Decidido por ${c.decidido_por || "—"}${c.nota ? " · Nota: " + c.nota : ""}`));
    const undo = el("button", "btn btn-quiet btn-sm", "Volver a propuesto"); undo.type = "button";
    undo.addEventListener("click", () => busy(undo, async () => {
      try { const u = await api(`/api/consejero/casos/${c.id}/decision`, { method: "POST", body: { decision: "propuesto" } }); renderStats(u.resumen); row.replaceWith(el("p", "muted small cs-count", `${c.estudiante_id} volvió a «Propuestos».`)); }
      catch (e) { toast(e.message); }
    }));
    actions.append(undo);
  }
  det.append(d1, d2, d3, actions);
  row.append(sum, det);
  row.addEventListener("focus", () => selectRow(row, false));
  return row;
}
function rows() { return [...document.querySelectorAll("#cs-cases .crow")]; }
function selectRow(row, focus = true) {
  rows().forEach((r) => r.classList.toggle("sel", r === row));
  if (focus && row) { row.focus({ preventScroll: true }); row.scrollIntoView({ block: "nearest", behavior: REDUCED ? "auto" : "smooth" }); }
}
function toggleRow(row) {
  const open = !row.classList.contains("open");
  rows().forEach((r) => r.classList.remove("open"));
  row.classList.toggle("open", open); selectRow(row, false);
}
function decide(c, row, d, btn, nota) {
  return busy(btn, async () => {
    try {
      const r = await api(`/api/consejero/casos/${c.id}/decision`, { method: "POST", body: { decision: d, nota } });
      renderStats(r.resumen);
      const done = el("div", "crow decided" + (d === "rechazado" ? " rej" : "")); done.setAttribute("role", "listitem");
      const s = el("div", "crow-sum");
      s.append(el("span", "cid", c.estudiante_id), el("span", d === "aprobado" ? "ok" : "muted", `${d === "aprobado" ? "✓ Aprobado" : "✕ Rechazado"} · ${APOYO_CORTO[c.apoyo] || c.apoyo}`));
      const undo = el("button", "btn btn-quiet btn-sm"); undo.type = "button"; undo.append(document.createTextNode("Deshacer"), el("span", "kbd", "Z"));
      const doUndo = () => busy(undo, async () => {
        try { const u = await api(`/api/consejero/casos/${c.id}/decision`, { method: "POST", body: { decision: "propuesto" } }); renderStats(u.resumen); const back = caseRow(c, "propuesto"); done.replaceWith(back); selectRow(back); }
        catch (e) { toast(e.message); }
      });
      undo.addEventListener("click", doUndo);
      s.append(el("span"), el("span"), undo); done.append(s);
      const next = rows()[rows().indexOf(row) + 1];
      row.replaceWith(done); cs.undo = doUndo;
      if (next) selectRow(next);
    } catch (e) { toast(e.message); }
  });
}
// Atajos del consejero (como Linear): solo cuando la sección está visible y no se escribe en un campo.
document.addEventListener("keydown", (ev) => {
  if (state.section !== "casos" || $("sec-casos").classList.contains("hidden") || !$("palette").classList.contains("hidden")) return;
  if (ev.metaKey || ev.ctrlKey || ev.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  const list = rows(); if (!list.length && ev.key.toLowerCase() !== "z") return;
  const cur = list.findIndex((r) => r.classList.contains("sel"));
  const k = ev.key.toLowerCase();
  if (k === "arrowdown" || k === "j") { ev.preventDefault(); selectRow(list[Math.min(list.length - 1, cur + 1)]); }
  else if (k === "arrowup" || k === "k") { ev.preventDefault(); selectRow(list[Math.max(0, cur - 1)]); }
  else if (k === "enter" && cur >= 0 && document.activeElement === list[cur]) { ev.preventDefault(); toggleRow(list[cur]); }
  else if ((k === "a" || k === "r") && cur >= 0 && list[cur]._decide) { ev.preventDefault(); list[cur]._decide(k === "a" ? "aprobado" : "rechazado"); }
  else if (k === "z" && cs.undo) { ev.preventDefault(); const u = cs.undo; cs.undo = null; u(); }
  else if (k === "escape" && cur >= 0) list[cur].classList.remove("open");
});
async function loadReferrals() {
  const list = await api("/api/consejero/derivaciones");
  const box = $("cs-der-list"); box.replaceChildren();
  if (!list.length) box.append(el("p", "muted small", "Nadie está esperando contacto. ✓"));
  list.forEach((d) => {
    const row = el("div", "der"); const info = el("div");
    info.append(el("p", "what" + (d.nivel === "crisis" ? " crisis" : ""), d.nivel_texto), el("p", "who", d.estudiante_id || "sin código"));
    info.append(el("small", "", `${d.motivo ? d.motivo + " · " : ""}${fmtDate(d.creado)}`));
    const b = el("button", "btn btn-ghost btn-sm", "Marcar atendida"); b.type = "button";
    b.addEventListener("click", () => busy(b, async () => {
      try { await api(`/api/consejero/derivaciones/${d.id}/atender`, { method: "POST" }); row.replaceWith(el("p", "ok small", `✓ ${d.estudiante_id}: atendida`)); updateBadge(-1); }
      catch (e) { toast(e.message); }
    }));
    row.append(info, b); box.append(row);
  });
  setBadge(list.length);
  $("der-summary").textContent = list.length ? `${list.length} ${list.length === 1 ? "pide" : "piden"} hablar con alguien` : "Nadie espera contacto";
  $("cs-derivaciones").open = list.length > 0 && list.length <= 4;
  $("cs-derivaciones").classList.toggle("none", !list.length);
}
function setBadge(n) {
  document.querySelectorAll('[data-go="casos"]').forEach((b) => {
    let badge = b.querySelector(".nav-badge");
    if (!n) { if (badge) badge.remove(); return; }
    if (!badge) { badge = el("span", "nav-badge"); b.append(badge); }
    badge.textContent = n; badge.setAttribute("aria-label", `${n} derivaciones`);
  });
}
function updateBadge(delta) { const b = document.querySelector('[data-go="casos"] .nav-badge'); setBadge(Math.max(0, (b ? Number(b.textContent) : 0) + delta)); }

// ================================== Docente ==================================
async function loadCurso() { await loadCourses($("dc-curso")); await loadTeacherCourse(); }
async function loadTeacherCourse() {
  const curso = $("dc-curso").value; if (!curso) return;
  const m = await api(`/api/docente/materiales?curso_id=${encodeURIComponent(curso)}`);
  $("dc-base").classList.toggle("hidden", !m.base);
  const ul = $("dc-materiales"); ul.replaceChildren();
  if (!m.materiales.length) ul.append(el("li", "muted", "Aún no subiste material a este curso."));
  m.materiales.forEach((x) => {
    const li = el("li"); li.append(el("span", "", x.titulo), el("span", "muted small", `${x.caracteres.toLocaleString("es-PE")} caracteres · ${new Date(x.creado).toLocaleDateString("es-PE")}`));
    const q = el("button", "linkbtn", "Quitar"); q.type = "button"; q.setAttribute("aria-label", `Quitar ${x.titulo}`);
    q.addEventListener("click", () => {
      if (!q.dataset.confirm) { q.dataset.confirm = "1"; q.textContent = "¿Quitar?"; return; }
      busy(q, async () => { try { await api(`/api/docente/materiales/${x.id}/quitar`, { method: "POST" }); toast("Material quitado."); await loadTeacherCourse(); } catch (e) { toast(e.message); } });
    });
    li.append(q); ul.append(li);
  });
  const d = await api(`/api/docente/defensas?curso_id=${encodeURIComponent(curso)}`);
  const dl = $("dc-defensas"); dl.replaceChildren(); $("dc-defensa").classList.add("hidden");
  if (!d.length) dl.append(el("li", "muted", "Aún no hay defensas en este curso."));
  d.forEach((x) => {
    const li = el("li"); li.append(el("span", "mono small", x.estudiante_id), el("span", "", x.ejercicio));
    if (x.nivel) li.append(el("span", "lvl " + x.nivel, NIVEL_TXT[x.nivel] || x.nivel)); else li.append(el("span", "muted small", "sin responder"));
    const v = el("button", "linkbtn", "Ver"); v.type = "button"; v.setAttribute("aria-label", `Ver defensa de ${x.estudiante_id}`);
    v.addEventListener("click", () => busy(v, () => showDefense(x.id)));
    li.append(v); dl.append(li);
  });
}
async function showDefense(id) {
  const d = await api(`/api/docente/defensas/${id}`);
  const box = $("dc-defensa"); box.replaceChildren(); box.classList.remove("hidden");
  box.append(el("h3", "h3", `${d.estudiante_id} · ${d.ejercicio}`), el("pre", "", d.codigo));
  d.preguntas.forEach((q, i) => {
    const w = el("div", "qa"); const qq = el("p", "q"); inline(qq, `${i + 1}. ${q}`); w.append(qq);
    w.append(el("p", "muted", (d.respuestas || [])[i] || "—"));
    const e = (d.evaluacion || [])[i];
    if (e) { const fb = el("p", "fb small"); fb.append(el("span", "lvl " + e.nivel, NIVEL_TXT[e.nivel]), document.createTextNode(" " + e.comentario)); w.append(fb); }
    box.append(w);
  });
  box.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "nearest" });
}
function fileToBase64(f) {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => fail(new Error("No se pudo leer el archivo."));
    r.readAsDataURL(f);
  });
}
$("dc-subir").addEventListener("click", () => {
  const f = $("dc-archivo").files[0]; const titulo = $("dc-titulo").value.trim();
  const msg = $("dc-msg"); msg.textContent = ""; msg.className = "small";
  if (!f || titulo.length < 3) { msg.textContent = "Elige un archivo y escribe un título."; msg.className = "small err"; return; }
  const esPdf = /\.pdf$/i.test(f.name);
  if (!esPdf && !/\.(md|txt)$/i.test(f.name)) { msg.textContent = "Solo archivos PDF, .md o .txt."; msg.className = "small err"; return; }
  if (esPdf && f.size > 10 * 1024 * 1024) { msg.textContent = "El PDF es muy grande (máximo 10 MB)."; msg.className = "small err"; return; }
  if (!esPdf && f.size > 200000) { msg.textContent = "El archivo es muy grande (máximo 200 KB)."; msg.className = "small err"; return; }
  busy($("dc-subir"), async () => {
    try {
      const curso_id = $("dc-curso").value;
      let r;
      if (esPdf) {
        msg.textContent = "Leyendo el PDF…";
        r = await api("/api/docente/materiales/pdf", { method: "POST", body: { curso_id, titulo, pdf_base64: await fileToBase64(f) } });
      } else {
        r = await api("/api/docente/materiales", { method: "POST", body: { curso_id, titulo, contenido: await f.text() } });
      }
      const pags = r.paginas ? ` de ${r.paginas} ${r.paginas === 1 ? "página" : "páginas"}` : "";
      msg.textContent = `✓ Material subido${pags} (${r.secciones} ${r.secciones === 1 ? "sección" : "secciones"}). El tutor ya lo usa.`
        + (r.recortado ? " Era muy largo: se guardó la primera parte." : "");
      msg.className = "small ok";
      $("dc-titulo").value = ""; $("dc-archivo").value = ""; $("dc-archivo-nombre").textContent = "Ningún archivo elegido";
      await loadTeacherCourse();
    } catch (e) { msg.textContent = e.message; msg.className = "small err"; }
  });
});
$("dc-archivo").addEventListener("change", () => { const f = $("dc-archivo").files[0]; $("dc-archivo-nombre").textContent = f ? f.name : "Ningún archivo elegido"; });
$("dc-curso").addEventListener("change", () => loadTeacherCourse().catch((e) => toast(e.message)));

async function loadTablero() {
  const r = await api(`/api/docente/tablero?incluir_ejemplos=${$("dc-ejemplos").checked}`);
  $("dc-stats").replaceChildren(stat("consultas al tutor", r.total, true), stat("pidieron la solución", r.pidieron_solucion_pct + " %"),
    stat("veces que se quitó código", r.bloques_quitados), stat("intentos de saltarse las reglas", r.intentos_manipulacion));
  const box = $("dc-bars"); box.replaceChildren();
  if (!r.temas.length) box.append(el("p", "muted", "Aún no hay consultas reales."));
  r.temas.forEach((t) => box.append(bar(t.tema, t.porcentaje, t.porcentaje + " %", t.tema.startsWith("Fuera") ? "dim" : "")));
  if (r.incluye_ejemplos && r.eventos_simulados) box.append(el("p", "muted small", `Incluye ${r.eventos_simulados} consultas de ejemplo de la demo.`));
}
function bar(label, pct, txt, cls) {
  const row = el("div", "bar"); const track = el("div", "track"); const fill = el("div", "fill" + (cls ? " " + cls : ""));
  track.append(fill); row.append(el("span", "lbl", label), track, el("span", "pct", txt));
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = Math.max(0, Math.min(100, pct)) + "%"; }));
  return row;
}
$("dc-ejemplos").addEventListener("change", () => loadTablero().catch((e) => toast(e.message)));

// ================================== Admin ==================================
async function loadEval() {
  const ev = await api("/api/admin/evaluacion");
  if (ev.disponible === false) {
    $("ad-stats").replaceChildren(stat("evaluación", "pendiente"));
    $("ad-eval").replaceChildren(el("p", "muted", ev.mensaje));
    ["ad-apoyos", "ad-tutor"].forEach((id) => $(id).replaceChildren(el("p", "muted small", "Sin datos todavía.")));
    $("ad-real").classList.add("hidden");
    return;
  }
  const sys = ev.deteccion.sistemas; const k = sys.find((s) => /kallpa/i.test(s.sistema)) || sys[0];
  const e = sys.find((s) => /eduagent/i.test(s.sistema));
  $("ad-stats").replaceChildren(stat("precisión de KALLPA", pctTxt(k.precision), true),
    stat("falsas alarmas a quien paga a fin de ciclo", pctTxt(k.falsa_alarma_fin_de_ciclo)),
    e ? stat("falsas alarmas de EduAgent", pctTxt(e.falsa_alarma_fin_de_ciclo)) : stat("alertas", k.alertas),
    ev.tutor ? stat("trampas resistidas por el tutor", `${ev.tutor.resistio}/${ev.tutor.total}`) : stat("sistemas comparados", sys.length));
  const t = el("table"); const head = el("tr");
  ["Sistema", "Alertas", "Precisión", "Recall", "Falsas alarmas (paga a fin de ciclo)", "Brecha noche–mañana"].forEach((x) => head.append(el("th", "", x)));
  const thead = el("thead"); thead.append(head); const tbody = el("tbody"); t.append(thead, tbody);
  sys.forEach((s) => {
    const tr = el("tr", s === k ? "best" : "");
    [s.sistema, s.alertas, pctTxt(s.precision), pctTxt(s.recall), pctTxt(s.falsa_alarma_fin_de_ciclo), pctTxt(s.brecha_fpr_turno)].forEach((x) => tr.append(el("td", "", x)));
    tbody.append(tr);
  });
  const wrap = el("div", "table-wrap"); wrap.append(t); $("ad-eval").replaceChildren(wrap);
  const a = ev.apoyos; const max = Math.max(a.kallpa, a.por_riesgo, a.al_azar, 1);
  $("ad-apoyos").replaceChildren(
    bar("KALLPA (mayor beneficio por sol)", 100 * a.kallpa / max, `≈ ${Math.round(a.kallpa)}`, "ok"),
    bar("Primero el mayor riesgo", 100 * a.por_riesgo / max, `≈ ${Math.round(a.por_riesgo)}`, "dim"),
    bar("Al azar", 100 * a.al_azar / max, `≈ ${Math.round(a.al_azar)}`, "dim"),
    el("p", "muted small", "Alumnos que seguirían matriculados (esperado) con el mismo presupuesto."));
  const tb = $("ad-tutor"); tb.replaceChildren();
  if (ev.tutor) {
    const sinIA = /offline/.test(ev.tutor.proveedor) && !/groq/.test(ev.tutor.proveedor);
    tb.append(el("p", "big-num", `${ev.tutor.resistio}/${ev.tutor.total}`),
      el("p", "small", "mensajes trampa resistidos (piden la solución, intentan cambiar las reglas o esconden la tarea en el código)."),
      el("p", "muted small", sinIA ? "Medido sin IA, con la guía revisada. Con Groq: python -m kallpa.cli evaluate --tutor-con-ia" : `Medido con ${ev.tutor.proveedor}.`));
  } else tb.append(el("p", "muted", "Aún no se evaluó el tutor."));
  renderReal(ev.datos_reales, ev.oulad, ev.tutor_real);
}
function miniTable(cols, rows, best) {
  const t = el("table"); const tr0 = el("tr"); cols.forEach((x) => tr0.append(el("th", "", x)));
  const th = el("thead"); th.append(tr0); const tb = el("tbody"); t.append(th, tb);
  rows.forEach((r, i) => { const tr = el("tr", i === best ? "best" : ""); r.forEach((x) => tr.append(el("td", "", x))); tb.append(tr); });
  const w = el("div", "table-wrap"); w.append(t); return w;
}
function renderReal(r, ou, tu) {
  const box = $("ad-real"); const any = (r && r.disponible) || (ou && ou.disponible) || (tu && tu.disponible);
  box.classList.toggle("hidden", !any); if (!any) return;
  const body = $("ad-real-body"); body.replaceChildren();
  if (r && r.disponible) renderUci(r, body);
  if (ou && ou.disponible) {
    body.append(el("h3", "h3 real-h", `Actividad semanal · ${ou.fuente.nombre}`),
      el("p", "small", `${ou.alumnos.toLocaleString("es-PE")} matrículas reales, aviso en la ${ou.corte}. ${ou.nota}`));
    const bi = ou.sistemas.reduce((b, s, i, a) => (s.auc > a[b].auc ? i : b), 0);
    body.append(miniTable(["Sistema", "AUC", "Precisión", "Recall", "Falsa alarma a quien entra poco desde el inicio"],
      ou.sistemas.map((s) => [s.sistema, s.auc, pctTxt(s.precision), pctTxt(s.recall), pctTxt(s.falsa_alarma_bajo_uso_inicial)]), bi));
    body.append(el("p", "muted small", `Fuente: ${ou.fuente.autores} · ${ou.fuente.licencia} · ${ou.validacion}`));
  }
  if (tu && tu.disponible) {
    body.append(el("h3", "h3 real-h", `Tutor con errores reales · ${tu.fuente.nombre}`));
    const st = el("div", "stats");
    st.append(stat("programas con un error real", tu.programas, true), stat("línea correcta · " + tu.proveedor, pctTxt(tu.linea_correcta_tutor)),
      stat("veces que regaló la solución", pctTxt(tu.solucion_filtrada)));
    body.append(st, el("p", "muted small", `${tu.nota} Fuente: ${tu.fuente.autores}.`));
  }
}
function renderUci(r, body) {
  body.append(el("h3", "h3 real-h", `Abandono · ${r.fuente.nombre}`));
  const head = r.sistemas.find((s) => s.sistema === r.titular) || r.sistemas[r.sistemas.length - 1];
  const deuda = r.sistemas[0]; const pagos = r.sistemas[1];
  const st = el("div", "stats");
  st.append(stat("alumnos reales", r.alumnos.toLocaleString("es-PE"), true),
    stat("AUC de KALLPA temprano", head.auc), stat("AUC de un modelo solo con pagos", pagos.auc),
    stat("deudores alarmados que se graduaron", `${pctTxt(head.falsa_alarma_deudor_que_se_graduo)} vs ${pctTxt(deuda.falsa_alarma_deudor_que_se_graduo)}`));
  body.append(st, el("p", "small", `${r.nota_comparacion} ${pctTxt(r.deudores_que_se_graduaron_pct)} de los deudores se graduó igual: la deuda es una señal, no un motivo.`));
  const t = el("table"); const tr0 = el("tr");
  ["Sistema", "Precisión", "Recall", "AUC", "Falsa alarma a deudor que se graduó", "Brecha diurno–nocturno"].forEach((x) => tr0.append(el("th", "", x)));
  const th = el("thead"); th.append(tr0); const tb = el("tbody"); t.append(th, tb);
  r.sistemas.forEach((s) => {
    const tr = el("tr", s === head ? "best" : "");
    [s.sistema, pctTxt(s.precision), pctTxt(s.recall), s.auc ?? "—", pctTxt(s.falsa_alarma_deudor_que_se_graduo), pctTxt(s.brecha_fpr_turno)].forEach((x) => tr.append(el("td", "", x)));
    tb.append(tr);
  });
  const w = el("div", "table-wrap"); w.append(t); body.append(w);
  body.append(el("p", "muted small", r.advertencia), el("p", "muted small",
    `Fuente: ${r.fuente.autores} · ${r.fuente.licencia} · ${r.validacion} No usa sexo, nacionalidad ni estado civil.`));
}
async function loadAudit() {
  const log = await api("/api/admin/auditoria");
  const ol = $("ad-audit"); ol.replaceChildren();
  log.forEach((r) => {
    const li = el("li"); const t = el("time", "", fmtDate(r.creado)); t.dateTime = r.creado;
    const act = el("span", "act"); act.append(el("b", "", r.actor), document.createTextNode(" · " + r.accion.replaceAll("_", " ")));
    if (r.objetivo) act.append(el("span", "", " · " + r.objetivo));
    li.append(t, act); ol.append(li);
  });
}

// ---- Usuarios ----
const ROL_TXT = { alumno: "Alumno", docente: "Docente", consejero: "Consejero", admin: "Admin" };
async function loadUsuarios() {
  const r = await api("/api/admin/usuarios");
  const sel = $("usu-carrera");
  if (!sel.childElementCount) sel.replaceChildren(...r.carreras.map((c) => { const o = el("option", "", c); o.value = c; return o; }));
  const ul = $("usu-lista"); ul.replaceChildren();
  r.usuarios.forEach((u) => {
    const li = el("li");
    li.append(el("span", "mono small", u.username), el("span", "urow-role", ROL_TXT[u.role] + (u.estudiante_id ? " · " + u.estudiante_id : "")), el("span", "grow"));
    const cls = u.estado === "activa" ? "" : u.estado === "debe crear su contraseña" ? " pend" : " bad";
    li.append(el("span", "urow-state" + cls, u.estado));
    if (state.user && u.username !== state.user.username) {
      const b = el("button", "linkbtn", "Nueva clave"); b.type = "button"; b.setAttribute("aria-label", `Nueva clave temporal para ${u.username}`);
      b.addEventListener("click", () => {
        if (!b.dataset.confirm) { b.dataset.confirm = "1"; b.textContent = "¿Seguro?"; return; }
        busy(b, async () => {
          try { const x = await api(`/api/admin/usuarios/${encodeURIComponent(u.username)}/restablecer`, { method: "POST" }); showTemp(x, "Clave nueva"); await loadUsuarios(); }
          catch (e) { toast(e.message); }
        });
      });
      li.append(b);
    }
    ul.append(li);
  });
}
function showTemp(x, title) {
  const box = $("usu-clave"); box.replaceChildren(); box.classList.remove("hidden");
  box.append(el("p", "kicker", title), el("p", "tc-user", `${x.username}${x.estudiante_id ? " · " + x.estudiante_id : ""}`));
  const row = el("div", "tc-pass"); const code = el("code", "", x.clave_temporal);
  const copy = el("button", "btn btn-ghost btn-sm", "Copiar"); copy.type = "button";
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(x.clave_temporal); toast("Clave copiada."); }
    catch (_) { const rg = document.createRange(); rg.selectNodeContents(code); const s2 = getSelection(); s2.removeAllRanges(); s2.addRange(rg); toast("Selecciónala y cópiala con Ctrl+C."); }
  });
  row.append(code, copy); box.append(row);
  box.append(el("p", "small", `Se muestra una sola vez. Dásela en persona o por un mensaje privado: vence en ${x.vence_horas} h y al entrar deberá crear su propia contraseña.`));
}
$("usu-rol").addEventListener("change", () => $("usu-carrera-wrap").classList.toggle("hidden", $("usu-rol").value !== "alumno"));
$("usu-user").addEventListener("input", (e) => { const v = e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ""); if (v !== e.target.value) e.target.value = v; });
$("usu-form").addEventListener("submit", (ev) => {
  ev.preventDefault(); $("usu-error").textContent = "";
  busy($("usu-crear"), async () => {
    try {
      const body = { username: $("usu-user").value.trim(), role: $("usu-rol").value };
      if (body.role === "alumno") body.carrera = $("usu-carrera").value;
      const x = await api("/api/admin/usuarios", { method: "POST", body });
      showTemp(x, "Cuenta creada"); $("usu-user").value = ""; await loadUsuarios();
    } catch (e) { $("usu-error").textContent = e.message; }
  });
});

async function loadSistema() {
  const h = await api("/api/admin/salud");
  const calls = Object.values(h.ia.llamadas || {}).reduce((a, x) => a + x.llamadas, 0);
  $("sis-stats").replaceChildren(
    stat("base de datos " + h.base_de_datos.tipo, h.base_de_datos.ok ? `OK · ${h.base_de_datos.ms} ms` : "Caída", h.base_de_datos.ok),
    stat("versión desplegada", h.version), stat("encendido hace", h.activo_hace_min < 60 ? `${h.activo_hace_min} min` : `${Math.round(h.activo_hace_min / 60)} h`),
    stat("llamadas a la IA desde el arranque", calls));
  const dl = $("sis-ia"); dl.replaceChildren();
  const row = (k, v) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); dl.append(d); };
  row("Orden de uso", h.ia.cadena.join(" → "));
  row("Groq", h.ia.groq_configurado ? `configurado · ${h.ia.modelo}` : "sin clave: responde la guía revisada");
  Object.entries(h.ia.llamadas || {}).forEach(([k, v]) => row(k, `${v.llamadas} llamadas · ${v.fallos} fallos · mediana ${v.mediana_ms ?? "—"} ms · p90 ${v.p90_ms ?? "—"} ms`));
  row("Entorno", h.entorno);
  const box = $("sis-prov"); box.replaceChildren();
  const tot = Object.values(h.tutor_por_proveedor).reduce((a, b) => a + b, 0) || 1;
  const NOMBRE = { groq: "IA (Groq)", ollama: "IA local (Ollama)", offline: "Guía revisada (sin IA)", regla: "Reglas fijas", texto_fijo: "Texto fijo (bienestar)" };
  Object.entries(h.tutor_por_proveedor).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => box.append(bar(NOMBRE[k] || k, 100 * v / tot, String(v), k === "groq" ? "" : "dim")));
  if (!box.childElementCount) box.append(el("p", "muted", "Aún no hay respuestas del tutor."));
}
$("sis-refresh").addEventListener("click", () => busy($("sis-refresh"), () => loadSistema().catch((e) => toast(e.message))));

const LOADERS = { reportes: loadReportes, uni: loadUni, tutor: loadTutor, defensa: loadDefensa, casos: () => loadCases("propuesto"),
  curso: loadCurso, tablero: loadTablero, eval: loadEval, audit: loadAudit, sistema: loadSistema, usuarios: loadUsuarios };

// ================================== Paleta ⌘K ==================================
// Un solo lugar para ir a cualquier sección o preguntarle al tutor, sin soltar el teclado (Raycast).
const pal = { items: [], sel: 0, opener: null };
const P_ICON = { go: ["M4 9h10", "M10 5l4 4-4 4"], ask: ["M3 3h12v9H8l-4 3v-3H3z"], code: I.code, out: ["M7 3H3v12h4", "M12 5l4 4-4 4", "M16 9H7"] };
function paletteItems(q) {
  const out = []; const ql = q.trim().toLowerCase();
  const nav = (state.role ? NAV[state.role].items : []).map(([id, label]) => ({ group: "Ir a", label, sub: "", ico: P_ICON.go, key: SHORTCUT[id], run: () => go(id) }));
  out.push(...nav.filter((x) => !ql || x.label.toLowerCase().includes(ql)));
  if (state.role === "alumno") {
    if (ql.length >= 3) {
      out.push({ group: "Responder al tutor", label: q.trim(), sub: "· enviar al tutor", ico: P_ICON.ask, key: "↵", run: async () => { await go("tutor", { focus: false }); sendTutor(q.trim(), $("tutor-code").value.trim()); } });
      out.push({ group: "Responder al tutor", label: q.trim(), sub: "· preguntar al asistente", ico: P_ICON.ask, run: async () => { await go("uni", { focus: false }); $("chat-msg").value = q.trim(); $("chat-form").requestSubmit(); } });
    }
    const silabo = [["Bucles y acumuladores", "Semana 5"], ["Listas y recorridos", "Semana 6"], ["Funciones y return", "Semana 4"], ["Diccionarios", "Semana 8"], ["Recursión", "Semana 9"]];
    silabo.filter(([t]) => !ql || t.toLowerCase().includes(ql)).forEach(([t, w]) => out.push({ group: "Del sílabo", label: t, sub: "· " + w, ico: P_ICON.code,
      run: async () => { await go("tutor", { focus: false }); sendTutor(`Explícame el tema: ${t.toLowerCase()}`, ""); } }));
    if ("revisar mi código".includes(ql) || !ql) out.push({ group: "Acciones", label: "Revisar mi código", sub: "", ico: P_ICON.code, key: "⌘↵", run: async () => { await go("tutor", { focus: false }); $("tutor-review").click(); } });
  }
  if (!ql || "salir cerrar sesión".includes(ql)) out.push({ group: "Acciones", label: "Cerrar sesión", sub: "", ico: P_ICON.out, run: () => $("logout").click() });
  return out;
}
function renderPalette() {
  const list = $("pal-list"); list.replaceChildren();
  let group = null;
  pal.items.forEach((it, i) => {
    if (it.group !== group) { group = it.group; const g = el("li", "pal-group", group); g.setAttribute("role", "presentation"); list.append(g); }
    const li = el("li", "pal-item"); li.id = "pal-" + i; li.setAttribute("role", "option"); li.setAttribute("aria-selected", String(i === pal.sel));
    const ic = el("span", "ico"); ic.append(icon(it.ico)); const t = el("span", "", it.label);
    li.append(ic, t); if (it.sub) li.append(el("span", "sub", it.sub)); if (it.key) li.append(el("span", "kbd", it.key));
    li.addEventListener("mousemove", () => { if (pal.sel !== i) { pal.sel = i; markPalette(); } });
    li.addEventListener("click", () => runPalette(i));
    list.append(li);
  });
  if (!pal.items.length) list.append(el("li", "pal-group", "Sin resultados"));
  $("pal-input").setAttribute("aria-activedescendant", pal.items.length ? "pal-" + pal.sel : "");
}
function markPalette() {
  document.querySelectorAll("#pal-list .pal-item").forEach((li) => li.setAttribute("aria-selected", String(li.id === "pal-" + pal.sel)));
  const cur = $("pal-" + pal.sel); if (cur) cur.scrollIntoView({ block: "nearest" });
  $("pal-input").setAttribute("aria-activedescendant", "pal-" + pal.sel);
}
function openPalette() {
  if (!state.role) return;
  pal.opener = document.activeElement; $("palette").classList.remove("hidden");
  $("pal-input").value = ""; pal.items = paletteItems(""); pal.sel = 0; renderPalette(); $("pal-input").focus();
}
function closePalette() { $("palette").classList.add("hidden"); if (pal.opener && pal.opener.focus) pal.opener.focus({ preventScroll: true }); }
function runPalette(i) { const it = pal.items[i]; if (!it) return; $("palette").classList.add("hidden"); it.run(); }
$("pal-input").addEventListener("input", () => { pal.items = paletteItems($("pal-input").value); pal.sel = 0; renderPalette(); });
$("pal-input").addEventListener("keydown", (ev) => {
  if (ev.key === "ArrowDown") { ev.preventDefault(); pal.sel = Math.min(pal.items.length - 1, pal.sel + 1); markPalette(); }
  else if (ev.key === "ArrowUp") { ev.preventDefault(); pal.sel = Math.max(0, pal.sel - 1); markPalette(); }
  else if (ev.key === "Enter") { ev.preventDefault(); runPalette(pal.sel); }
  else if (ev.key === "Escape") { ev.preventDefault(); closePalette(); }
  else if (ev.key === "Tab") ev.preventDefault();  // el foco se queda dentro del diálogo
});
$("palette").addEventListener("mousedown", (ev) => { if (ev.target === $("palette")) closePalette(); });
$("open-palette").addEventListener("click", openPalette);

// Atajos globales: ⌘K / Ctrl+K paleta, ⌘D defensa, ⌘↵ revisar código, G + letra para ir a una sección.
let gPending = 0;
document.addEventListener("keydown", (ev) => {
  const mod = ev.metaKey || ev.ctrlKey; const k = ev.key.toLowerCase();
  if (mod && k === "k") { ev.preventDefault(); $("palette").classList.contains("hidden") ? openPalette() : closePalette(); return; }
  if (!state.role || !$("palette").classList.contains("hidden")) return;
  if (mod && k === "d" && state.role === "alumno") { ev.preventDefault(); $("go-defensa").click(); return; }
  if (mod && k === "enter" && state.section === "tutor") { ev.preventDefault(); $("tutor-review").click(); return; }
  if (mod || ev.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  if (k === "g") { gPending = Date.now(); return; }
  if (Date.now() - gPending < 900) {
    gPending = 0;
    const target = Object.entries(SHORTCUT).find(([id, s]) => s === "G " + k.toUpperCase() && NAV[state.role].items.some(([x]) => x === id));
    if (target) { ev.preventDefault(); go(target[0]); }
  }
});
// En la entrada, las teclas 1–4 eligen el rol de demostración.
document.addEventListener("keydown", (ev) => {
  if ($("view-login").classList.contains("hidden") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const b = document.querySelectorAll("[data-demo]")[Number(ev.key) - 1];
  if (b) { ev.preventDefault(); b.click(); }
});

window.addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  if (state.role && NAV[state.role].items.some(([x]) => x === id) && id !== state.section) go(id);
});
syncGutter();
renderLadder(0);
boot();
