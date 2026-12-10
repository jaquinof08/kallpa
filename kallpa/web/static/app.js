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
    const me = await api("/api/sesion");
    if (!me.conectado) throw new Error("sin sesión");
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
    addBot({ respuesta: "Hola, soy el asistente de KALLPA. Pregúntame por un trámite, tu avance o cómo te sientes.", fuentes: [] });
  }
  await loadCourses($("tu-curso"));
  if (!$("tutor-log").childElementCount) {
    addBot({ respuesta: "Hola, soy tu tutor de programación. Cuéntame en qué estás trabado o pega tu error: te guío paso a paso.", fuentes: [] }, $("tutor-log"));
  }
}

async function loadCourses(select) {
  const list = await api("/api/cursos");
  const current = select.value;
  select.replaceChildren(...list.map((c) => { const o = el("option", "", `${c.id} · ${c.nombre}`); o.value = c.id; return o; }));
  if (current && list.some((c) => c.id === current)) select.value = current;
  return list;
}

function showTab(name) {
  $("panel-uni").classList.toggle("hidden", name !== "uni");
  $("panel-tutor").classList.toggle("hidden", name !== "tutor");
  $("tab-uni").classList.toggle("ghost", name !== "uni");
  $("tab-tutor").classList.toggle("ghost", name !== "tutor");
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

$("tutor-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const msg = $("tutor-msg").value.trim();
  const code = $("tutor-code").value.trim();
  if (!msg) return;
  const log = $("tutor-log");
  addUser(msg, code, log);
  $("tutor-msg").value = ""; $("tutor-code").value = "";
  const btn = $("tutor-form").querySelector("button[type=submit]");
  btn.disabled = true;
  try { addBot(await api("/api/tutor/chat", { method: "POST", body: { curso_id: $("tu-curso").value, mensaje: msg, codigo: code } }), log); }
  catch (e) { addBot({ respuesta: e.message, fuentes: [] }, log); }
  finally { btn.disabled = false; }
});
$("tutor-msg").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); $("tutor-form").requestSubmit(); }
});
$("tu-curso").addEventListener("change", () => {
  $("tutor-log").replaceChildren();
  addBot({ respuesta: "Cambiaste de curso: ahora respondo con el material de " + $("tu-curso").selectedOptions[0].textContent + ".", fuentes: [] }, $("tutor-log"));
});

// ---- Defiende tu código ---------------------------------------------------------------------------
const NIVEL_TXT = { alta: "entiende bien", media: "entiende en parte", baja: "necesita repasar" };
$("df-go").addEventListener("click", async () => {
  $("df-msg").textContent = "";
  const ejercicio = $("df-ejercicio").value.trim();
  const codigo = $("df-codigo").value.trim();
  if (ejercicio.length < 3 || codigo.length < 10) { $("df-msg").textContent = "Escribe el nombre del ejercicio y pega tu código."; return; }
  $("df-go").disabled = true;
  try {
    const r = await api("/api/tutor/defensa", { method: "POST", body: { curso_id: $("tu-curso").value, ejercicio, codigo } });
    const box = $("df-questions"); box.replaceChildren();
    box.append(el("p", "", "Responde con tus propias palabras:"));
    const inputs = r.preguntas.map((q, i) => {
      const wrap = el("div", "qa"); wrap.append(el("div", "q", `${i + 1}. `)); inline(wrap.firstChild, q);
      const ta = el("textarea"); ta.rows = 3; ta.maxLength = 1500; wrap.append(ta); box.append(wrap); return ta;
    });
    const send = el("button", "", "Enviar respuestas");
    send.addEventListener("click", async () => {
      if (inputs.some((t) => t.value.trim().length < 3)) { $("df-msg").textContent = "Responde las tres preguntas."; return; }
      send.disabled = true;
      try {
        const ev2 = await api(`/api/tutor/defensa/${r.id}/respuestas`, { method: "POST", body: { respuestas: inputs.map((t) => t.value) } });
        ev2.evaluacion.forEach((e, i) => {
          const fb = el("p", "note"); fb.append(el("span", `lvl ${e.nivel}`, NIVEL_TXT[e.nivel])); fb.append(document.createTextNode(" " + e.comentario));
          inputs[i].replaceWith(el("p", "", inputs[i].value)); box.children[i + 1].append(fb);
        });
        const g = el("p", "strong", "Resultado: "); g.append(el("span", `lvl ${ev2.nivel_global}`, NIVEL_TXT[ev2.nivel_global]));
        box.append(g, el("p", "muted", "Tu docente verá este resumen para ayudarte. No es una nota."));
        send.remove();
        const again = el("button", "ghost", "Defender otro código");
        again.addEventListener("click", () => { box.classList.add("hidden"); $("df-start").classList.remove("hidden"); $("df-codigo").value = ""; $("df-go").disabled = false; });
        box.append(again);
      } catch (e) { $("df-msg").textContent = e.message; send.disabled = false; }
    });
    box.append(send);
    $("df-start").classList.add("hidden"); box.classList.remove("hidden");
  } catch (e) { $("df-msg").textContent = e.message; $("df-go").disabled = false; }
});

document.querySelectorAll("[data-checkin]").forEach((b) =>
  b.addEventListener("click", async () => {
    try {
      const r = await api("/api/alumno/checkin", { method: "POST", body: { respuesta: b.dataset.checkin } });
      $("al-checkin-msg").textContent = r.mensaje;
      document.querySelectorAll("[data-checkin]").forEach((x) => (x.disabled = true));
    } catch (e) { $("al-checkin-msg").textContent = e.message; }
  })
);

function scrollChat(log) { log.scrollTop = log.scrollHeight; }
function addUser(text, code, log = $("chat-log")) {
  const m = el("div", "msg user");
  renderText(m, text);
  if (code) m.append(el("pre", "", code));
  log.append(m);
  scrollChat(log);
}
const LEVEL_NAME = { pregunta_guia: "pregunta guía", pista: "pista", ejemplo_parecido: "ejemplo parecido" };
function addBot(r, log = $("chat-log")) {
  const special = r.agente === "bienestar" || r.agente === "retencion";
  const m = el("div", "msg bot" + (special ? " bienestar" : ""));
  renderText(m, r.respuesta);
  if (r.aviso_bienestar) m.append(el("div", "notice", `✓ Se avisó a ${r.aviso_a || "Bienestar Universitario"}.`));
  if (r.revision && r.revision.length) {
    // «Aquí sí, por aquí no»: revisión exacta del código, línea por línea (hecha sin ejecutarlo).
    const box = el("ul", "revision");
    box.setAttribute("aria-label", "Revisión de tu código");
    r.revision.forEach((f) => {
      const li = el("li", "rev " + (f.tipo === "bien" ? "ok" : "warn"));
      li.append(el("span", "rev-line", "L" + f.linea), el("span", "rev-mark", f.tipo === "bien" ? "✓" : "→"));
      const txt = el("span", "rev-text"); renderText(txt, f.texto); li.append(txt);
      box.append(li);
    });
    m.append(box);
  }
  if (r.ir_a_tutor) { const b = el("button", "ghost", "Ir al Tutor de Programación"); b.addEventListener("click", () => showTab("tutor")); m.append(b); }
  const meta = el("div", "meta");
  (r.fuentes || []).forEach((f) => meta.append(el("span", "chip", "Fuente: " + f.replace(/^\[|\]$/g, ""))));
  if (r.nivel_nombre) meta.append(el("span", "chip level", "ayuda: " + (LEVEL_NAME[r.nivel_nombre] || r.nivel_nombre)));
  // Transparencia (Ley 31814): se avisa cuando responde una IA; si no, es un texto revisado por la universidad.
  if (r.proveedor === "groq" || r.proveedor === "ollama") meta.append(el("span", "chip ia", "Respuesta generada con IA"));
  else if (r.proveedor) meta.append(el("span", "chip", "Respuesta automática revisada"));
  if (r.filtros && r.filtros.codigo_quitado) meta.append(el("span", "chip level", "código quitado por seguridad"));
  if (meta.childElementCount) m.append(meta);
  log.append(m);
  scrollChat(log);
}

$("chat-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const msg = $("chat-msg").value.trim();
  if (!msg) return;
  addUser(msg, "");
  $("chat-msg").value = "";
  const btn = $("chat-form").querySelector("button[type=submit]");
  btn.disabled = true;
  try { addBot(await api("/api/chat", { method: "POST", body: { mensaje: msg } })); }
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
async function loadTeacherCourse() {
  const curso = $("dc-curso").value;
  if (!curso) return;
  const m = await api(`/api/docente/materiales?curso_id=${encodeURIComponent(curso)}`);
  $("dc-base").classList.toggle("hidden", !m.base);
  const ul = $("dc-materiales"); ul.replaceChildren();
  if (!m.materiales.length) ul.append(el("li", "muted", "Aún no subiste material a este curso."));
  m.materiales.forEach((x) => {
    const li = el("li", "", `${x.titulo} · ${x.caracteres.toLocaleString("es-PE")} caracteres · ${new Date(x.creado).toLocaleDateString("es-PE")} `);
    const q = el("button", "linkbtn", "quitar");
    q.addEventListener("click", async () => { try { await api(`/api/docente/materiales/${x.id}/quitar`, { method: "POST" }); loadTeacherCourse(); } catch (e) { $("dc-msg").textContent = e.message; } });
    li.append(q); ul.append(li);
  });
  const d = await api(`/api/docente/defensas?curso_id=${encodeURIComponent(curso)}`);
  const dl = $("dc-defensas"); dl.replaceChildren(); $("dc-defensa").classList.add("hidden");
  if (!d.length) dl.append(el("li", "muted", "Aún no hay defensas en este curso."));
  d.forEach((x) => {
    const li = el("li", "", `${x.estudiante_id} · ${x.ejercicio} `);
    li.append(el("span", `lvl ${x.nivel}`, NIVEL_TXT[x.nivel] || x.nivel));
    const v = el("button", "linkbtn", " ver"); v.addEventListener("click", () => showDefense(x.id)); li.append(v);
    dl.append(li);
  });
}

async function showDefense(id) {
  const d = await api(`/api/docente/defensas/${id}`);
  const box = $("dc-defensa"); box.replaceChildren(); box.classList.remove("hidden");
  box.append(el("h3", "", `${d.estudiante_id} · ${d.ejercicio}`), el("pre", "", d.codigo));
  d.preguntas.forEach((q, i) => {
    const w = el("div", "qa"); const qq = el("div", "q"); inline(qq, `${i + 1}. ${q}`); w.append(qq);
    w.append(el("p", "", (d.respuestas || [])[i] || "—"));
    const e = (d.evaluacion || [])[i];
    if (e) { const fb = el("p", "note"); fb.append(el("span", `lvl ${e.nivel}`, NIVEL_TXT[e.nivel])); fb.append(document.createTextNode(" " + e.comentario)); w.append(fb); }
    box.append(w);
  });
}

$("dc-subir").addEventListener("click", async () => {
  const f = $("dc-archivo").files[0];
  const titulo = $("dc-titulo").value.trim();
  $("dc-msg").textContent = "";
  if (!f || titulo.length < 3) { $("dc-msg").textContent = "Elige un archivo y escribe un título."; return; }
  if (!/\.(md|txt)$/i.test(f.name)) { $("dc-msg").textContent = "Solo archivos .md o .txt."; return; }
  if (f.size > 200000) { $("dc-msg").textContent = "El archivo es muy grande (máximo 200 KB)."; return; }
  try {
    const contenido = await f.text();
    const r = await api("/api/docente/materiales", { method: "POST", body: { curso_id: $("dc-curso").value, titulo, contenido } });
    $("dc-msg").textContent = `✓ Material subido (${r.secciones} ${r.secciones === 1 ? "sección" : "secciones"}). El tutor ya lo usa.`;
    $("dc-titulo").value = ""; $("dc-archivo").value = ""; $("dc-archivo-nombre").textContent = "Ningún archivo elegido";
    loadTeacherCourse();
  } catch (e) { $("dc-msg").textContent = e.message; }
});
$("dc-curso").addEventListener("change", loadTeacherCourse);

async function loadTeacher() {
  await loadCourses($("dc-curso"));
  await loadTeacherCourse();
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
    const wrap = el("div", "table-wrap"); wrap.append(t, el("p", "swipe-hint muted", "Desliza la tabla hacia los lados para ver todo →"));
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

$("dc-archivo").addEventListener("change", () => {
  const f = $("dc-archivo").files[0];
  $("dc-archivo-nombre").textContent = f ? f.name : "Ningún archivo elegido";
});
