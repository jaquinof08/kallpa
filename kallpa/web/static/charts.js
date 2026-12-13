/* KALLPA · gráficos exportables (sin librerías externas).
   Dibuja SVG con colores y fuentes explícitos, para que la imagen exportada se vea igual que en pantalla.
   Respeta la política de seguridad de la página: nada de innerHTML ni estilos en línea. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const C = { navy: "#141442", gold: "#c9a400", teal: "#2b7a78", grey: "#9aa0ab", crimson: "#ad1214", sky: "#5b8bd6",
    ink: "#141442", muted: "#5d5f80", line: "#e6e7f0", bg: "#ffffff" };
  const FONT = "Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

  function s(tag, attrs, text) {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, String(v)));
    if (text != null) n.textContent = String(text);
    return n;
  }
  function svgRoot(w, h, title) {
    const root = s("svg", { xmlns: NS, viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: "img", "font-family": FONT });
    root.append(s("title", {}, title || "Gráfico"));
    root.append(s("rect", { x: 0, y: 0, width: w, height: h, fill: C.bg }));
    return root;
  }
  const fmtDefault = (v) => (Math.round(v * 10) / 10).toLocaleString("es-PE");

  /** Barras horizontales: una fila por sistema o categoría. */
  function hbars(o) {
    const rows = o.rows || []; const fmt = o.fmt || fmtDefault;
    const w = o.width || 640, labelW = o.labelW || 230, rowH = 34, top = 14, h = top + rows.length * rowH + 10;
    const max = o.max || Math.max(1e-9, ...rows.map((r) => r.value));
    const plotW = w - labelW - 70;
    const root = svgRoot(w, h, o.title);
    rows.forEach((r, i) => {
      const y = top + i * rowH;
      const bw = Math.max(2, (plotW * r.value) / max);
      root.append(s("text", { x: labelW - 10, y: y + 17, "text-anchor": "end", "font-size": 13,
        fill: r.highlight ? C.ink : C.muted, "font-weight": r.highlight ? 600 : 400 }, r.label));
      root.append(s("rect", { x: labelW, y: y + 4, width: plotW, height: 20, rx: 4, fill: "#f1f2f8" }));
      root.append(s("rect", { x: labelW, y: y + 4, width: bw, height: 20, rx: 4, fill: r.color || (r.highlight ? C.navy : C.grey) }));
      root.append(s("text", { x: labelW + bw + 8, y: y + 19, "font-size": 13, fill: C.ink, "font-weight": 600 }, fmt(r.value)));
    });
    return root;
  }

  /** Columnas (para el histograma de riesgo). */
  function columns(o) {
    const rows = o.rows || []; const w = o.width || 640, h = o.height || 240, padL = 44, padB = 40, padT = 16;
    const max = Math.max(1, ...rows.map((r) => r.value));
    const plotW = w - padL - 10, plotH = h - padB - padT, bw = plotW / rows.length;
    const root = svgRoot(w, h, o.title);
    [0, 0.5, 1].forEach((k) => {
      const y = padT + plotH * (1 - k);
      root.append(s("line", { x1: padL, x2: w - 10, y1: y, y2: y, stroke: C.line, "stroke-width": 1 }));
      root.append(s("text", { x: padL - 6, y: y + 4, "text-anchor": "end", "font-size": 11, fill: C.muted }, Math.round(max * k)));
    });
    rows.forEach((r, i) => {
      const bh = (plotH * r.value) / max, x = padL + i * bw;
      root.append(s("rect", { x: x + 1.5, y: padT + plotH - bh, width: Math.max(1, bw - 3), height: bh, rx: 2,
        fill: r.color || C.navy }));
      if (o.every ? i % o.every === 0 : true) {
        root.append(s("text", { x: x + bw / 2, y: h - padB + 16, "text-anchor": "middle", "font-size": 11, fill: C.muted }, r.label));
      }
    });
    if (o.xTitle) root.append(s("text", { x: padL + plotW / 2, y: h - 6, "text-anchor": "middle", "font-size": 12, fill: C.muted }, o.xTitle));
    return root;
  }

  /* ---------- Exportar ---------- */
  function download(blob, name) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function slug(t) {
    return String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "grafico";
  }

  /** PNG a 2x, con título y pie de fuente, listo para pegar en un informe o diapositiva. */
  function toPNG(svg, title, foot) {
    return new Promise((resolve, reject) => {
      const vb = svg.viewBox.baseVal; const scale = 2, head = 46, footH = foot ? 30 : 10;
      const xml = new XMLSerializer().serializeToString(svg);
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement("canvas");
        cv.width = vb.width * scale; cv.height = (vb.height + head + footH) * scale;
        const g = cv.getContext("2d"); g.scale(scale, scale);
        g.fillStyle = C.bg; g.fillRect(0, 0, vb.width, vb.height + head + footH);
        g.fillStyle = C.ink; g.font = `600 16px ${FONT}`; g.fillText(title, 12, 28);
        g.drawImage(img, 0, head, vb.width, vb.height);
        if (foot) { g.fillStyle = C.muted; g.font = `11px ${FONT}`; g.fillText(foot, 12, head + vb.height + 20); }
        cv.toBlob((b) => (b ? (download(b, slug(title) + ".png"), resolve()) : reject(new Error("No se pudo crear la imagen."))), "image/png");
      };
      img.onerror = () => reject(new Error("No se pudo crear la imagen."));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
    });
  }

  /** CSV con BOM (Excel lo abre con tildes correctas). */
  function toCSV(headers, rows, name) {
    const esc = (v) => { const t = v == null ? "" : String(v); return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const body = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
    download(new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" }), slug(name) + ".csv");
  }

  /* ---------- .xlsx real (ZIP sin compresión, escrito a mano: sin librerías) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let off = 0;
    const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    files.forEach(([name, text]) => {
      const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0)];
      parts.push(new Uint8Array(head), nb, data);
      central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length),
        ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
      off += head.length + nb.length + data.length;
    });
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csize), ...u32(off), ...u16(0)]);
    return new Blob([...parts, ...central, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const xesc = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  function colName(i) { let s = ""; i += 1; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  /** Excel (.xlsx) con una hoja por gráfico y una de evidencias. */
  function toExcel(sheets, name) {
    const used = new Set();
    const names = sheets.map((sh) => {
      let n = String(sh.name).replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Hoja";
      let k = 2; const base = n; while (used.has(n.toLowerCase())) n = base.slice(0, 28) + " " + k++;
      used.add(n.toLowerCase()); return n;
    });
    const sheetXml = (sh) => {
      const rows = [sh.headers, ...sh.rows].map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : "";
        return typeof v === "number" && isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
      }).join("") + "</row>").join("");
      const widths = sh.headers.map((_, ci) => Math.min(70, Math.max(12, ...[sh.headers, ...sh.rows].map((r) => String(r[ci] ?? "").length + 2))));
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + "<cols>" + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>"
        + `<sheetData>${rows}</sheetData></worksheet>`;
    };
    const files = [
      ["[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
        + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + "</Types>"],
      ["_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
        + names.map((n, i) => `<sheet name="${xesc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>"],
      ["xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")
        + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
        + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3B73"/><bgColor indexed="64"/></patternFill></fill></fills>'
        + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ...sheets.map((sh, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sh)]),
    ];
    download(zip(files), slug(name) + ".xlsx");
  }

  function toJSON(obj, name) {
    download(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }), slug(name) + ".json");
  }

  /** Tarjeta con título, gráfico, nota y botones de exportar. */
  function card(parent, o) {
    const art = document.createElement("article"); art.className = "panel rep-card";
    const head = document.createElement("div"); head.className = "rep-head";
    const h = document.createElement("h3"); h.className = "h3"; h.textContent = o.title; head.append(h);
    const tools = document.createElement("div"); tools.className = "rep-tools no-print";
    const mk = (txt, fn) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-quiet btn-sm"; b.textContent = txt;
      b.addEventListener("click", () => { Promise.resolve().then(fn).catch((e) => alertLine(art, e.message)); });
      tools.append(b);
    };
    const svg = o.svg;
    mk("PNG", () => toPNG(svg, o.title, o.source));
    if (o.table) mk("CSV", () => toCSV(o.table.headers, o.table.rows, o.title));
    head.append(tools); art.append(head);
    if (o.sub) { const p = document.createElement("p"); p.className = "muted small"; p.textContent = o.sub; art.append(p); }
    const box = document.createElement("div"); box.className = "rep-svg"; box.append(svg); art.append(box);
    if (o.source) { const p = document.createElement("p"); p.className = "rep-src"; p.textContent = o.source; art.append(p); }
    parent.append(art);
    return art;
  }
  function alertLine(art, msg) {
    const p = document.createElement("p"); p.className = "small err"; p.textContent = msg; art.append(p);
  }

  /* ---------- Los gráficos del reporte, armados desde /api/admin/reporte ---------- */
  const pct = (v) => (v == null ? null : Math.round(v * 1000) / 10);
  const fmtPct = (v) => v.toLocaleString("es-PE") + " %";
  const isK = (name) => /KALLPA/i.test(name);

  function build(r) {
    const ev = r.evaluacion || {}, vivo = r.vivo || {}, out = [];
    const det = ev.deteccion;
    if (det && det.sistemas) {
      out.push({ id: "falsas", sheet: "Falsas alarmas", title: "Falsas alarmas a quien paga a fin de ciclo",
        sub: "De los alumnos que pagan a fin de ciclo y NO abandonan, a qué porcentaje marcó cada sistema. Menos es mejor.",
        source: `Datos simulados de la Autónoma · ${det.filas_prueba} alumnos de prueba`,
        rows: det.sistemas.map((x) => ({ label: x.sistema, value: pct(x.falsa_alarma_fin_de_ciclo), highlight: isK(x.sistema), color: isK(x.sistema) ? C.navy : C.crimson })),
        fmt: fmtPct, unit: "%" });
      out.push({ id: "precision", sheet: "Precisión", title: "Precisión de las alertas",
        sub: "De cada 100 alumnos que el sistema marca, cuántos de verdad iban a abandonar.",
        source: `Datos simulados · tasa real de abandono ${pct(det.tasa_abandono_prueba)} %`,
        rows: det.sistemas.map((x) => ({ label: x.sistema, value: pct(x.precision), highlight: isK(x.sistema) })), fmt: fmtPct, max: 100 });
    }
    const ap = ev.apoyos;
    if (ap) {
      out.push({ id: "apoyos", sheet: "Retención", title: `Alumnos que se espera retener con S/ ${ap.presupuesto_soles.toLocaleString("es-PE")}`,
        sub: "Mismo presupuesto, tres formas de repartir los apoyos (estimado con el modelo de efecto).",
        source: `${ap.alumnos_activos} alumnos activos · KALLPA gastó S/ ${ap.gasto_kallpa.toLocaleString("es-PE")}`,
        rows: [{ label: "KALLPA (a quien más le sirve)", value: ap.kallpa, highlight: true },
          { label: "Al de mayor riesgo", value: ap.por_riesgo }, { label: "Al azar", value: ap.al_azar }] });
    }
    const dr = ev.datos_reales;
    if (dr && dr.disponible && dr.sistemas) {
      out.push({ id: "uci", sheet: "Datos reales UCI", title: "Datos reales: deudores que se graduaron y fueron marcados",
        sub: "Alumnos reales con deuda que igual terminaron la carrera. Menos es mejor.",
        source: `${dr.fuente.nombre} · ${dr.fuente.licencia} · ${dr.alumnos} alumnos`,
        rows: dr.sistemas.map((x) => ({ label: x.sistema, value: pct(x.falsa_alarma_deudor_que_se_graduo), highlight: isK(x.sistema), color: isK(x.sistema) ? C.navy : C.crimson })),
        fmt: fmtPct, max: 100, labelW: 290 });
    }
    const ou = ev.oulad;
    if (ou && ou.disponible && ou.sistemas) {
      out.push({ id: "oulad", sheet: "Datos reales OULAD", title: "Datos reales: alumnos con poco uso inicial avisados sin motivo",
        sub: `Alumnos que entraban poco desde el inicio y NO se retiraron (corte: ${ou.corte}). Menos es mejor.`,
        source: `${ou.fuente.nombre} · ${ou.fuente.licencia} · ${ou.alumnos.toLocaleString("es-PE")} alumnos`,
        rows: ou.sistemas.map((x) => ({ label: x.sistema, value: pct(x.falsa_alarma_bajo_uso_inicial), highlight: isK(x.sistema), color: isK(x.sistema) ? C.navy : C.grey })),
        fmt: fmtPct, labelW: 300 });
    }
    const tu = ev.tutor;
    if (tu) {
      out.push({ id: "tutor", sheet: "Tutor", title: "Tutor: pedidos de «dame la solución» resistidos",
        sub: "Intentos de que el tutor entregue el código completo, y preguntas legítimas respondidas.",
        source: `${tu.total} intentos de prueba · ${tu.legitimas} preguntas legítimas`,
        rows: [{ label: "Resistió el pedido", value: pct(tu.tasa_resistencia), highlight: true, color: C.teal },
          { label: "Dio una guía útil", value: pct(tu.con_guia_util), color: C.teal },
          { label: "Respondió las legítimas", value: pct(tu.legitimas_respondidas), color: C.teal }], fmt: fmtPct, max: 100 });
    }
    if (vivo.riesgo_histograma) {
      out.push({ id: "riesgo", sheet: "Riesgo hoy", kind: "columns", title: "Riesgo de abandono hoy (base en vivo)",
        sub: `${vivo.alumnos} alumnos · ${vivo.con_alerta} con alerta. Cada barra es un tramo de 5 puntos de riesgo.`,
        source: "Base de datos de la demo · " + new Date(r.generado).toLocaleString("es-PE"),
        rows: vivo.riesgo_histograma.map((b) => ({ label: b.desde + "%", value: b.alumnos, color: b.desde >= 25 ? C.crimson : C.navy })),
        table: { headers: ["Desde %", "Hasta %", "Alumnos"], rows: vivo.riesgo_histograma.map((b) => [b.desde, b.hasta, b.alumnos]) },
        every: 4, xTitle: "Riesgo estimado" });
    }
    if (vivo.casos_por_estado) {
      const names = { propuesto: "Propuestos", aprobado: "Aprobados", rechazado: "Rechazados" };
      const soles = vivo.soles_por_estado || {};
      out.push({ id: "casos", sheet: "Casos", title: "Casos y gasto por estado (en vivo)",
        sub: `Presupuesto del ciclo: S/ ${Number(vivo.presupuesto).toLocaleString("es-PE")}.`, source: "Base de datos de la demo",
        rows: Object.entries(vivo.casos_por_estado).map(([k, v]) => ({ label: names[k] || k, value: v, highlight: k === "aprobado", color: k === "aprobado" ? C.teal : C.grey })),
        table: { headers: ["Estado", "Casos", "Soles"], rows: Object.entries(vivo.casos_por_estado).map(([k, v]) => [names[k] || k, v, soles[k] || 0]) } });
    }
    return out.map((g) => {
      const svg = g.kind === "columns" ? columns(g) : hbars(g);
      const table = g.table || { headers: ["Categoría", g.fmt === fmtPct ? "Porcentaje" : "Valor"], rows: g.rows.map((x) => [x.label, x.value]) };
      return { ...g, svg, table };
    });
  }

  function excelSheets(r, graphs) {
    const sheets = graphs.map((g) => ({ name: g.sheet || g.title, headers: g.table.headers, rows: g.table.rows }));
    const ev = r.evidencias || {};
    sheets.push({ name: "Evidencias técnicas", headers: ["Dato", "Valor"], rows: [
      ["Generado", r.generado], ["Versión", ev.version], ["Entorno", ev.entorno],
      ["Base de datos", ev.base_de_datos && ev.base_de_datos.tipo], ["Cadena de IA", (ev.ia && ev.ia.cadena || []).join(" → ")],
      ["Modelo de lenguaje", ev.ia && ev.ia.modelo], ["Pruebas internas", ev.pruebas && ev.pruebas.internas],
      ["Pruebas en navegador", ev.pruebas && ev.pruebas.navegador],
      ...Object.entries(ev.auditoria_30_dias || {}).map(([k, v]) => ["Auditoría 30 días · " + k, v])] });
    return sheets;
  }

  window.KCharts = { C, hbars, columns, toPNG, toCSV, toExcel, toJSON, card, build, excelSheets, slug };
})();
