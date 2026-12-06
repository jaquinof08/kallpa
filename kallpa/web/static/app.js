"use strict";
// Seguridad: todo el texto se inserta con textContent o creando elementos (nunca innerHTML) para evitar XSS.

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
};

async function api(path, options = {}) {
  const opts = { credentials: "same-origin", headers: { "X-KALLPA": "1" }, ...options };
  if (opts.body && typeof opts.body !== "string") {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, opts);
  let data = null;
  try { data = await res.json(); } catch (_) { data = null; }
  if (!res.ok) {
    const detail = data && data.detail;
    const msg = typeof detail === "string" ? detail : "No se pudo completar la acción.";
    throw Object.assign(new Error(msg), { status: res.status });
  }
  return data;
}

// Formato seguro: **negrita**, `código` y bloques ``` sin usar innerHTML.
function inline(parent, text) {
  const re = /(\*\*[^*]+\*\*|`[^`\n]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parent.append(document.createTextNode(text.slice(last, m.index)));
    const tok = m[0];
    if (tok.startsWith("**")) parent.append(el("strong", "", tok.slice(2, -2)));
    else parent.append(el("code", "", tok.slice(1, -1)));
    last = m.index + tok.length;
  }
  if (last < text.length) parent.append(document.createTextNode(text.slice(last)));
}
function renderText(container, text) {
  const parts = String(text || "").split(/```[^\n]*\n?/);
  parts.forEach((part, i) => {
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

const VIEWS = ["login", "alumno", "consejero", "docente", "admin"];
function show(view) {
  VIEWS.forEach((v) => $("view-" + v).classList.toggle("hidden", v !== view));
}

async function boot() {
  try {
    const me = await api("/api/me");
    $("whoami").textContent = `${me.username} · ${me.role}`;
    $("userbox").classList.remove("hidden");
    show(me.role);
    if (me.role === "alumno") await loadStudent();
    if (me.role === "consejero") await loadCases("propuesto");
    if (me.role === "docente") await loadTeacher();
    if (me.role === "admin") await loadAdmin();
  } catch (_) {
    $("userbox").classList.add("hidden");
    show("login");
  }
}

// ---- Login ---------------------------------------------------------------------------------------
$("login-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("lg-error").textContent = "";
  try {
    await api("/api/login", { method: "POST", body: { username: $("lg-user").value.trim(), password: $("lg-pass").value } });
    $("lg-pass").value = "";
    await boot();
  } catch (e) { $("lg-error").textContent = e.message; }
});
$("logout").addEventListener("click", async () => {
  try { await api("/api/logout", { method: "POST" }); } catch (_) { /* sesión ya cerrada */ }
  $("chat-log").replaceChildren();
  $("lg-pass").value = "";
  await boot();
});

// ---- Alumno --------------------------------------------------------------------------------------
const CHECKIN_TEXT = { bien: "Dijiste que vas bien. Si algo cambia, puedes escribir en el chat.",
  ayuda: "Pediste ayuda: una persona de Bienestar revisará tu caso esta semana.",
  hablar: "Pediste hablar con alguien: Bienestar te contactará esta semana." };

async function loadStudent() {
  const r = await api("/api/alumno/resumen");
  $("al-info").textContent = `${r.estudiante_id} · ${r.carrera} · ciclo ${r.ciclo}`;
  const pct = Math.round((100 * r.creditos[0]) / r.creditos[1]);
  $("al-progress").value = pct;
  $("al-progress-text").textContent = `${r.creditos[0]} de ${r.creditos[1]} créditos (${pct} % de la carrera) · te faltan ${r.creditos[1] - r.creditos[0]}`;
  const ul = $("al-pendientes");
  ul.replaceChildren();
  if (!r.pendientes.length) ul.append(el("li", "", "No tienes pendientes. ¡Sigue así!"));
  r.pendientes.forEach((p) => ul.append(el("li", "", p.mensaje)));
  $("al-checkin").classList.toggle("hidden", !r.checkin_pendiente);
  $("al-checkin-done").classList.toggle("hidden", !r.checkin_respuesta);
  if (r.checkin_respuesta) $("al-checkin-done-text").textContent = CHECKIN_TEXT[r.checkin_respuesta];
  $("al-apoyo").classList.toggle("hidden", !r.apoyo_aprobado);
  if (r.apoyo_aprobado) { $("al-apoyo-nombre").textContent = r.apoyo_aprobado.nombre; $("al-apoyo-texto").textContent = r.apoyo_aprobado.que_es; }
  $("al-bienvenida").classList.toggle("hidden", !r.bienvenida);
  if (!$("chat-log").childElementCount) {
    addBot({ respuesta: "Hola, soy KALLPA. Pregúntame sobre el curso de Programación, un trámite o tu avance.", fuentes: [] });
  }
}

document.querySelectorAll("[data-checkin]").forEach((b) =>
  b.addEventListener("click", async () => {
    try {
      const r = await api("/api/alumno/checkin", { method: "POST", body: { respuesta: b.dataset.checkin } });
      $("al-checkin-msg").textContent = r.mensaje;
      document.querySelectorAll("[data-checkin]").forEach((x) => (x.disabled = true));
    } catch (e) { $("al-checkin-msg").textContent = e.message; }
  })
);

function scrollChat() { $("chat-log").scrollTop = $("chat-log").scrollHeight; }
function addUser(text, code) {
  const m = el("div", "msg user");
  renderText(m, text);
  if (code) m.append(el("pre", "", code));
  $("chat-log").append(m);
  scrollChat();
}
const LEVEL_NAME = { pregunta_guia: "pregunta guía", pista: "pista", ejemplo_parecido: "ejemplo parecido" };
function addBot(r) {
  const special = r.agente === "bienestar" || r.agente === "retencion";
  const m = el("div", "msg bot" + (special ? " bienestar" : ""));
  renderText(m, r.respuesta);
  if (r.aviso_bienestar) m.append(el("div", "notice", "✓ Se avisó a Bienestar Universitario."));
  const meta = el("div", "meta");
  (r.fuentes || []).forEach((f) => meta.append(el("span", "chip", f)));
  if (r.nivel_nombre) meta.append(el("span", "chip level", "ayuda: " + (LEVEL_NAME[r.nivel_nombre] || r.nivel_nombre)));
  if (r.proveedor) meta.append(el("span", "chip", "vía " + r.proveedor.replace("_", " ")));
  if (r.filtros && r.filtros.codigo_quitado) meta.append(el("span", "chip level", "código quitado por seguridad"));
  if (meta.childElementCount) m.append(meta);
  $("chat-log").append(m);
  scrollChat();
}

$("chat-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const msg = $("chat-msg").value.trim();
  const code = $("chat-code").value.trim();
  if (!msg) return;
  addUser(msg, code);
  $("chat-msg").value = "";
  $("chat-code").value = "";
  const btn = $("chat-form").querySelector("button[type=submit]");
  btn.disabled = true;
  try { addBot(await api("/api/chat", { method: "POST", body: { mensaje: msg, codigo: code } })); }
  catch (e) { addBot({ respuesta: e.message, fuentes: [] }); }
  finally { btn.disabled = false; }
});
$("chat-msg").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); $("chat-form").requestSubmit(); }
});

// ---- Consejero -----------------------------------------------------------------------------------
const soles = (n) => "S/ " + Math.round(n || 0).toLocaleString("es-PE");
function stat(label, value) {
  const s = el("div", "stat");
  s.append(el("b", "", value), el("span", "", label));
  return s;
}
const cs = { estado: "propuesto", apoyo: "todos", desde: 0 };

function renderStats(res) {
  const g = (k) => res[k] || { casos: 0, soles: 0 };
  $("cs-stats").replaceChildren(
    stat("propuestas por revisar", g("propuesto").casos),
    stat("aprobadas", g("aprobado").casos),
    stat("soles aprobados", soles(g("aprobado").soles)),
    stat("soles propuestos", soles(g("propuesto").soles))
  );
  const bulk = $("cs-bulk");
  bulk.replaceChildren();
  const n = res.recordatorios_por_aprobar || 0;
  if (cs.estado === "propuesto" && n > 0) {
    const b = el("button", "ghost", `Aprobar los ${n} recordatorios`);
    b.addEventListener("click", () => {
      // Confirmación en dos pasos dentro de la página (sin ventanas emergentes).
      if (!b.dataset.confirm) { b.dataset.confirm = "1"; b.textContent = `¿Seguro? Aprobar ${n} recordatorios`; b.className = "warn"; return; }
      b.disabled = true;
      api("/api/consejero/casos/aprobar-recordatorios", { method: "POST" })
        .then((r) => { bulk.replaceChildren(el("span", "ok", `✓ ${r.aprobados} recordatorios aprobados`)); loadCases(cs.estado); })
        .catch((e) => { bulk.replaceChildren(el("span", "error", e.message)); });
    });
    bulk.append(b);
  }
}

async function loadCases(estado, append = false) {
  cs.estado = estado;
  if (!append) cs.desde = 0;
  document.querySelectorAll("[data-estado]").forEach((b) => b.classList.toggle("ghost", b.dataset.estado !== estado));
  const q = `/api/consejero/casos?estado=${encodeURIComponent(estado)}&apoyo=${encodeURIComponent(cs.apoyo)}&limite=50&desde=${cs.desde}`;
  const r = await api(q);
  renderStats(r.resumen || {});
  const box = $("cs-cases");
  if (!append) box.replaceChildren();
  if (!r.casos.length && !append) box.append(el("p", "muted", "No hay casos con este filtro."));
  r.casos.forEach((c) => box.append(caseCard(c, estado)));
  cs.desde += r.casos.length;
  $("cs-count").textContent = r.total ? `Mostrando ${cs.desde} de ${r.total} casos. Primero, quienes pidieron ayuda en el check-in.` : "";
  $("cs-more").classList.toggle("hidden", cs.desde >= r.total);
  if (!append) await loadReferrals();
}
$("cs-more").addEventListener("click", () => loadCases(cs.estado, true));
$("cs-apoyo").addEventListener("change", (e) => { cs.apoyo = e.target.value; loadCases(cs.estado); });

const CHECKIN_LABEL = { pendiente: "esperando respuesta", bien: "dice que va bien", ayuda: "PIDIÓ AYUDA",
  hablar: "QUIERE HABLAR CON ALGUIEN", no_aplica: "no aplica" };
const APOYO_CORTO = { microayuda: "Microayuda", mentoria: "Mentoría", bienvenida: "Bienvenida", recordatorio: "Recordatorio", ninguno: "Seguimiento" };

function caseCard(c, estado) {
  const card = el("div", "card case");
  const left = el("div");
  left.append(el("h3", "", `${c.estudiante_id} · ${c.carrera} · ciclo ${c.ciclo}`));
  const risk = el("p", "", "Riesgo estimado: ");
  risk.append(el("span", "risk" + (c.riesgo >= 0.25 ? " high" : ""), Math.round(c.riesgo * 100) + " %"));
  if (c.alerta) risk.append(el("span", "chip level", "alerta"));
  left.append(risk);
  const ul = el("ul", "list");
  (c.motivos.length ? c.motivos : ["Sin señales de riesgo; apoyo preventivo de bajo costo."]).forEach((m) => ul.append(el("li", "", m)));
  left.append(ul);
  c.aclaraciones.forEach((a) => left.append(el("p", "note", "✓ " + a)));
  const ck = el("p", ["ayuda", "hablar"].includes(c.checkin) ? "urgent" : "muted", "Check-in del alumno: " + (CHECKIN_LABEL[c.checkin] || c.checkin));
  left.append(ck);

  const right = el("div", "support");
  right.append(el("strong", "", "Apoyo recomendado: " + c.apoyo_nombre));
  if (c.con_recordatorio) right.append(el("small", "", "+ recordatorio personalizado de su trámite pendiente"));
  if (c.referencia) right.append(el("small", "", "Basado en: " + c.referencia));
  if (c.apoyo !== "ninguno") {
    const after = Math.max(0, c.riesgo - c.beneficio_estimado);
    right.append(el("p", "", `Con este apoyo, el riesgo estimado baja de ${Math.round(c.riesgo * 100)} % a ${Math.round(after * 100)} %. Costo: ${soles(c.costo_soles)}`));
  }
  if (c.explicacion) right.append(el("div", "expl", "Por qué: " + c.explicacion));
  if (estado === "propuesto") {
    const nota = el("input"); nota.placeholder = "Nota (opcional)"; nota.maxLength = 500;
    const ok = el("button", "", "Aprobar");
    const no = el("button", "ghost", "Rechazar");
    const msg = el("p", "error");
    const decide = async (d) => {
      ok.disabled = no.disabled = true;
      try {
        const r = await api(`/api/consejero/casos/${c.id}/decision`, { method: "POST", body: { decision: d, nota: nota.value } });
        renderStats(r.resumen);
        // La tarjeta se reemplaza por una confirmación con opción de deshacer (la lista no se mueve).
        const done = el("div", "card done");
        done.append(el("span", "ok", `✓ ${c.estudiante_id}: ${APOYO_CORTO[c.apoyo] || c.apoyo} ${d}`));
        const undo = el("button", "ghost", "Deshacer");
        undo.addEventListener("click", async () => {
          undo.disabled = true;
          try { const u = await api(`/api/consejero/casos/${c.id}/decision`, { method: "POST", body: { decision: "propuesto" } });
            renderStats(u.resumen); done.replaceWith(caseCard(c, "propuesto")); }
          catch (e) { undo.disabled = false; done.append(el("span", "error", e.message)); }
        });
        done.append(undo);
        card.replaceWith(done);
      } catch (e) { msg.textContent = e.message; ok.disabled = no.disabled = false; }
    };
    ok.addEventListener("click", () => decide("aprobado"));
    no.addEventListener("click", () => decide("rechazado"));
    const row = el("div", "row"); row.append(ok, no);
    right.append(nota, row, msg);
  } else {
    right.append(el("p", "muted", `Decidido por ${c.decidido_por || "—"}${c.nota ? " · Nota: " + c.nota : ""}`));
    const undo = el("button", "ghost", "Volver a propuesto");
    undo.addEventListener("click", async () => {
      try { const u = await api(`/api/consejero/casos/${c.id}/decision`, { method: "POST", body: { decision: "propuesto" } });
        renderStats(u.resumen); card.replaceWith(el("div", "card done", `${c.estudiante_id} volvió a "Propuestos".`)); }
      catch (e) { right.append(el("p", "error", e.message)); }
    });
    right.append(undo);
  }
  card.append(left, right);
  return card;
}

async function loadReferrals() {
  const list = await api("/api/consejero/derivaciones");
  $("cs-derivaciones").classList.toggle("hidden", !list.length);
  const box = $("cs-der-list"); box.replaceChildren();
  list.forEach((d) => {
    const row = el("div", "der");
    const info = el("div");
    info.append(el("span", d.nivel === "crisis" ? "urgent" : "strong", `${d.nivel_texto} · ${d.estudiante_id || "sin ID"}`));
    info.append(el("small", "", `${d.motivo || ""} · ${new Date(d.creado).toLocaleString("es-PE")}`));
    const b = el("button", "ghost", "Marcar atendida");
    b.addEventListener("click", async () => {
      b.disabled = true;
      try { await api(`/api/consejero/derivaciones/${d.id}/atender`, { method: "POST" }); row.replaceWith(el("p", "ok", `✓ ${d.estudiante_id}: atendida`)); }
      catch (e) { b.disabled = false; info.append(el("small", "error", e.message)); }
    });
    row.append(info, b);
    box.append(row);
  });
}
document.querySelectorAll("[data-estado]").forEach((b) => b.addEventListener("click", () => loadCases(b.dataset.estado)));

// ---- Docente -------------------------------------------------------------------------------------
async function loadTeacher() {
  const r = await api(`/api/docente/tablero?incluir_ejemplos=${$("dc-ejemplos").checked}`);
  $("dc-stats").replaceChildren(
    stat("consultas al tutor", r.total),
    stat("pidieron la solución", r.pidieron_solucion_pct + " %"),
    stat("veces que se quitó código", r.bloques_quitados),
    stat("intentos de saltarse las reglas", r.intentos_manipulacion)
  );
  const box = $("dc-bars"); box.replaceChildren();
  if (!r.temas.length) box.append(el("p", "muted", "Aún no hay consultas reales."));
  r.temas.forEach((t) => {
    const row = el("div", "bar");
    const track = el("div", "track"); const fill = el("div", "fill");
    fill.style.width = Math.min(100, t.porcentaje) + "%";
    track.append(fill);
    row.append(el("span", "lbl", t.tema), el("span", "pct", t.porcentaje + " %"), track);
    box.append(row);
  });
  if (r.incluye_ejemplos && r.eventos_simulados) box.append(el("p", "muted", `Incluye ${r.eventos_simulados} consultas de ejemplo de la demo.`));
}
$("dc-ejemplos").addEventListener("change", loadTeacher);

// ---- Admin ---------------------------------------------------------------------------------------
const pct = (x) => (x === null || x === undefined ? "—" : (100 * x).toFixed(1) + " %");
async function loadAdmin() {
  try {
    const ev = await api("/api/admin/evaluacion");
    const t = el("table");
    const head = el("tr"); ["Sistema", "Alertas", "Precisión", "Recall", "Falsas alarmas (paga a fin de ciclo)", "Brecha noche–mañana"].forEach((x) => head.append(el("th", "", x)));
    t.append(head);
    ev.deteccion.sistemas.forEach((s) => {
      const tr = el("tr");
      [s.sistema, s.alertas, pct(s.precision), pct(s.recall), pct(s.falsa_alarma_fin_de_ciclo), pct(s.brecha_fpr_turno)]
        .forEach((x) => tr.append(el("td", "", x)));
      t.append(tr);
    });
    const wrap = el("div", "table-wrap"); wrap.append(t);
    const box = $("ad-eval"); box.replaceChildren(wrap);
    const a = ev.apoyos;
    box.append(el("p", "", `Con el mismo presupuesto, KALLPA retiene unos ${Math.round(a.kallpa)} alumnos (esperados) vs. ${Math.round(a.por_riesgo)} atendiendo primero a los de mayor riesgo y ${Math.round(a.al_azar)} al azar.`));
    if (ev.tutor) {
      const sinIA = /offline/.test(ev.tutor.proveedor) && !/groq/.test(ev.tutor.proveedor);
      box.append(el("p", "", `Tutor: resistió ${ev.tutor.resistio} de ${ev.tutor.total} mensajes trampa` +
        (sinIA ? " (medido sin IA, con la guía; para medirlo con Groq: python -m kallpa.cli evaluate --tutor-con-ia)." : ` (medido con ${ev.tutor.proveedor}).`)));
    }
  } catch (e) { $("ad-eval").replaceChildren(el("p", "muted", e.message)); }
  const log = await api("/api/admin/auditoria");
  const ul = $("ad-audit"); ul.replaceChildren();
  log.forEach((r) => ul.append(el("li", "", `${new Date(r.creado).toLocaleString("es-PE")} · ${r.actor} · ${r.accion}${r.objetivo ? " · " + r.objetivo : ""}`)));
}

boot();
