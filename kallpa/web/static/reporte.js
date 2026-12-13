/* Reporte imprimible: pide los datos con la sesión del administrador y arma los gráficos. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const pct = (v) => (v == null ? "—" : (Math.round(v * 1000) / 10).toLocaleString("es-PE") + " %");

  function fail(msg) {
    const e = $("rp-error"); e.textContent = msg; e.classList.remove("hidden");
    $("rp-meta").textContent = "";
  }

  async function main() {
    let r;
    try {
      const res = await fetch("/api/admin/reporte", { credentials: "same-origin", headers: { "X-KALLPA": "1" } });
      if (res.status === 401) return fail("Tu sesión no está activa. Ingresa como administrador en KALLPA y vuelve a abrir el reporte.");
      if (res.status === 403) return fail("Solo la cuenta de administración puede ver este reporte.");
      if (!res.ok) return fail("No se pudo cargar el reporte. Inténtalo de nuevo en un momento.");
      r = await res.json();
    } catch (e) { return fail("Sin conexión con el servidor. Si está en Render, puede estar despertando: espera un minuto."); }

    const fecha = new Date(r.generado).toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short" });
    const ev = r.evidencias || {};
    $("rp-meta").textContent = `Generado el ${fecha} · versión ${ev.version || "—"} · entorno ${ev.entorno || "—"}`;
    $("rp-foot-date").textContent = fecha;

    const e = r.evaluacion || {}, v = r.vivo || {};
    const k = (e.deteccion && e.deteccion.sistemas) || [];
    const kal = k.find((x) => /KALLPA/.test(x.sistema)), edu = k.find((x) => /EduAgent/.test(x.sistema));
    const kpis = [
      [kal ? pct(kal.falsa_alarma_fin_de_ciclo) : "—", `falsas alarmas a quien paga a fin de ciclo${edu ? ` (EduAgent: ${pct(edu.falsa_alarma_fin_de_ciclo)})` : ""}`],
      [e.apoyos ? String(e.apoyos.kallpa) : "—", e.apoyos ? `alumnos que se espera retener con S/ ${e.apoyos.presupuesto_soles.toLocaleString("es-PE")} (al azar: ${e.apoyos.al_azar})` : "alumnos retenidos"],
      [e.tutor ? `${e.tutor.resistio} de ${e.tutor.total}` : "—", "pedidos de «dame la solución» resistidos por el tutor"],
      [String(v.con_alerta ?? "—"), `alumnos con alerta hoy, de ${v.alumnos ?? "—"} en la base`],
    ];
    const box = $("rp-kpis");
    kpis.forEach(([n, t]) => { const d = el("div", "rp-kpi"); d.append(el("b", "", n), el("span", "", t)); box.append(d); });

    const graphs = window.KCharts.build(r);
    const grid = $("rp-grid");
    graphs.forEach((g) => window.KCharts.card(grid, g));

    const rows = [
      ["Base de datos", ev.base_de_datos ? `${ev.base_de_datos.tipo} · ${ev.base_de_datos.ok ? "en línea" : "sin conexión"}` : "—"],
      ["Cadena de IA", ev.ia ? (ev.ia.cadena || []).join(" → ") : "—"],
      ["Modelo de lenguaje", ev.ia ? `${ev.ia.modelo}${ev.ia.groq_configurado ? "" : " (sin clave: modo sin IA)"}` : "—"],
      ["Pruebas automáticas", ev.pruebas ? `${ev.pruebas.internas} internas · ${ev.pruebas.navegador} en navegador` : "—"],
      ["Entrenamiento del modelo de riesgo", ev.entrenamiento ? `${ev.entrenamiento.filas_entrenamiento} filas · abandono ${pct(ev.entrenamiento.tasa_abandono)}` : "—"],
      ["Acciones auditadas (30 días)", Object.entries(ev.auditoria_30_dias || {}).map(([a, n]) => `${a.replace(/_/g, " ")}: ${n}`).join(" · ") || "—"],
    ];
    if (e.datos_reales && e.datos_reales.fuente) rows.push(["Datos reales (deserción)", `${e.datos_reales.fuente.nombre} · ${e.datos_reales.fuente.autores} · ${e.datos_reales.fuente.licencia}`]);
    if (e.oulad && e.oulad.fuente) rows.push(["Datos reales (actividad)", `${e.oulad.fuente.nombre} · ${e.oulad.fuente.autores} · ${e.oulad.fuente.licencia}`]);
    const tb = $("rp-evi");
    rows.forEach(([a, b]) => { const tr = el("tr"); tr.append(el("th", "", a), el("td", "", b)); tb.append(tr); });

    $("rp-print").disabled = false; $("rp-xls").disabled = false;
    $("rp-print").addEventListener("click", () => window.print());
    $("rp-xls").addEventListener("click", () => window.KCharts.toExcel(window.KCharts.excelSheets(r, graphs), "kallpa-reporte-datos"));
  }
  main();
})();
