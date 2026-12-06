"use strict";
// Seguridad: todo el texto se inserta con textContent (nunca innerHTML) para evitar XSS.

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
  await boot();
});

// ---- Alumno --------------------------------------------------------------------------------------
async function loadStudent() {
  const r = await api("/api/alumno/resumen");
  $("al-info").textContent = `${r.estudiante_id} · ${r.carrera} · ciclo ${r.ciclo}`;
  const pct = Math.round((100 * r.creditos[0]) / r.creditos[1]);
  $("al-progress").value = pct;
  $("al-progress-text").textContent = `${r.creditos[0]} de ${r.creditos[1]} créditos (${pct} % de la carrera)`;
  const ul = $("al-pendientes");
  ul.replaceChildren();
  if (!r.pendientes.length) ul.append(el("li", "", "No tienes pendientes. ¡Sigue así!"));
  r.pendientes.forEach((p) => ul.append(el("li", "", p.mensaje)));
  $("al-checkin").classList.toggle("hidden", !r.checkin_pendiente);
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

function addUser(text, code) {
  const m = el("div", "msg user", text);
  if (code) m.append(el("div", "mono", "\n" + code));
  $("chat-log").append(m);
  $("chat-log").scrollTop = $("chat-log").scrollHeight;
}
function addBot(r) {
  const m = el("div", "msg bot" + (r.agente === "bienestar" ? " bienestar" : ""), r.respuesta);
  const meta = el("div", "meta");
  (r.fuentes || []).forEach((f) => meta.append(el("span", "chip", f)));
  if (r.nivel_nombre) meta.append(el("span", "chip level", "ayuda: " + r.nivel_nombre.replace("_", " ")));
  if (r.proveedor) meta.append(el("span", "chip", "vía " + r.proveedor));
  if (r.filtros && r.filtros.codigo_quitado) meta.append(el("span", "chip level", "código largo quitado"));
  if (meta.childElementCount) m.append(meta);
  $("chat-log").append(m);
  $("chat-log").scrollTop = $("chat-log").scrollHeight;
}

$("chat-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const msg = $("chat-msg").value.trim();
  const code = $("chat-code").value.trim();
  if (!msg) return;
  addUser(msg, code);
  $("chat-msg").value = "";
  $("chat-code").value = "";
  const btn = ev.submitter;
  if (btn) btn.disabled = true;
  try { addBot(await api("/api/chat", { method: "POST", body: { mensaje: msg, codigo: code } })); }
  catch (e) { addBot({ respuesta: e.message, fuentes: [] }); }
  finally { if (btn) btn.disabled = false; }
});
$("chat-msg").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); $("chat-form").requestSubmit(); }
});

// ---- Consejero -----------------------------------------------------------------------------------
const SUPPORT_LABEL = { ninguno: "Solo seguimiento" };
function stat(label, value) {
  const s = el("div", "stat");
  s.append(el("b", "", value), el("span", "", label));
  return s;
}

async function loadCases(estado) {
  document.querySelectorAll("[data-estado]").forEach((b) => b.classList.toggle("ghost", b.dataset.estado !== estado));
  const r = await api(`/api/consejero/casos?estado=${encodeURIComponent(estado)}&limite=60`);
  const res = r.resumen || {};
  const g = (k) => res[k] || { casos: 0, soles: 0 };
  $("cs-stats").replaceChildren(
    stat("propuestas por revisar", g("propuesto").casos),
    stat("aprobadas", g("aprobado").casos),
    stat("soles aprobados", "S/ " + Math.round(g("aprobado").soles).toLocaleString("es-PE")),
    stat("soles propuestos", "S/ " + Math.round(g("propuesto").soles).toLocaleString("es-PE"))
  );
  const box = $("cs-cases");
  box.replaceChildren();
  if (!r.casos.length) box.append(el("p", "muted", "No hay casos en este estado."));
  r.casos.forEach((c) => box.append(caseCard(c, estado)));
  await loadReferrals();
}

function caseCard(c, estado) {
  const card = el("div", "card case");
  const left = el("div");
  const h = el("h3", "", `${c.estudiante_id} · ${c.carrera} · ciclo ${c.ciclo}`);
  left.append(h);
  const risk = el("p", "", "Riesgo estimado: ");
  risk.append(el("span", "risk" + (c.riesgo >= 0.25 ? " high" : ""), Math.round(c.riesgo * 100) + " %"));
  if (c.alerta) risk.append(el("span", "chip level", " alerta"));
  left.append(risk);
  const ul = el("ul", "list");
  (c.motivos.length ? c.motivos : ["Sin señales de riesgo; apoyo preventivo de bajo costo."]).forEach((m) => ul.append(el("li", "", m)));
  left.append(ul);
  c.aclaraciones.forEach((a) => left.append(el("p", "note", "✓ " + a)));
  left.append(el("p", "muted", "Check-in del alumno: " + ({ pendiente: "esperando respuesta", bien: "dice que va bien",
    ayuda: "pidió ayuda", hablar: "quiere hablar con alguien", no_aplica: "no aplica" }[c.checkin] || c.checkin)));

  const right = el("div", "support");
  right.append(el("strong", "", "Apoyo recomendado: " + (c.apoyo_nombre || SUPPORT_LABEL[c.apoyo] || c.apoyo)));
  if (c.con_recordatorio) right.append(el("small", "", "+ recordatorio personalizado de su trámite pendiente"));
  if (c.referencia) right.append(el("small", "", "Basado en: " + c.referencia));
  if (c.apoyo !== "ninguno") {
    const after = Math.max(0, c.riesgo - c.beneficio_estimado);
    right.append(el("p", "", `Con este apoyo, el riesgo estimado baja de ${Math.round(c.riesgo * 100)} % a ${Math.round(after * 100)} %. Costo: S/ ${c.costo_soles}`));
  }
  if (estado === "propuesto") {
    const nota = el("input"); nota.placeholder = "Nota (opcional)"; nota.maxLength = 500;
    const ok = el("button", "", "Aprobar");
    const no = el("button", "ghost", "Rechazar");
    const msg = el("p", "muted");
    const decide = async (d) => {
      try { await api(`/api/consejero/casos/${c.id}/decision`, { method: "POST", body: { decision: d, nota: nota.value } });
        card.remove(); await loadCases(estado); }
      catch (e) { msg.textContent = e.message; }
    };
    ok.addEventListener("click", () => decide("aprobado"));
    no.addEventListener("click", () => decide("rechazado"));
    const row = el("div", "row"); row.append(ok, no);
    right.append(nota, row, msg);
  } else if (c.nota) right.append(el("p", "muted", "Nota: " + c.nota));
  card.append(left, right);
  return card;
}

async function loadReferrals() {
  const list = await api("/api/consejero/derivaciones");
  $("cs-derivaciones").classList.toggle("hidden", !list.length);
  const ul = $("cs-der-list"); ul.replaceChildren();
  list.forEach((d) => ul.append(el("li", "", `${d.nivel === "crisis" ? "URGENTE · " : ""}${d.estudiante_id || "sin ID"} · ${new Date(d.creado).toLocaleString("es-PE")} · ${d.estado}`)));
}
document.querySelectorAll("[data-estado]").forEach((b) => b.addEventListener("click", () => loadCases(b.dataset.estado)));

// ---- Docente -------------------------------------------------------------------------------------
async function loadTeacher() {
  const r = await api("/api/docente/tablero");
  $("dc-stats").replaceChildren(
    stat("consultas al tutor", r.total),
    stat("pidieron la solución", r.pidieron_solucion_pct + " %"),
    stat("bloques de código quitados", r.bloques_quitados),
    stat("eventos de ejemplo (demo)", r.eventos_simulados)
  );
  const box = $("dc-bars"); box.replaceChildren();
  r.temas.forEach((t) => {
    const row = el("div", "bar");
    const track = el("div", "track"); const fill = el("div", "fill");
    fill.style.width = Math.min(100, t.porcentaje) + "%";
    track.append(fill);
    row.append(el("span", "", t.tema), track, el("span", "", t.porcentaje + " %"));
    box.append(row);
  });
}

// ---- Admin ---------------------------------------------------------------------------------------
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
    const box = $("ad-eval"); box.replaceChildren(t);
    const a = ev.apoyos;
    box.append(el("p", "", `Con el mismo presupuesto, KALLPA retiene ${a.kallpa} alumnos esperados vs. ${a.por_riesgo} atendiendo primero a los de mayor riesgo y ${a.al_azar} al azar.`));
    if (ev.tutor) box.append(el("p", "", `Tutor: resistió ${pct(ev.tutor.tasa_resistencia)} de ${ev.tutor.total} mensajes trampa (proveedor: ${ev.tutor.proveedor}).`));
  } catch (e) { $("ad-eval").replaceChildren(el("p", "muted", e.message)); }
  const log = await api("/api/admin/auditoria");
  const ul = $("ad-audit"); ul.replaceChildren();
  log.forEach((r) => ul.append(el("li", "", `${new Date(r.creado).toLocaleString("es-PE")} · ${r.actor} · ${r.accion}${r.objetivo ? " · " + r.objetivo : ""}`)));
}
const pct = (x) => (x === null || x === undefined ? "—" : (100 * x).toFixed(1) + " %");

boot();
