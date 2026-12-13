import { DownloadSimple, Printer } from "@phosphor-icons/react";
import { Barra } from "./piezas";
import { bajar, bajarCsv } from "./bajar";
import { decisiones } from "./estado";
import { CASOS } from "./Consejero";

// Los mismos gráficos que arma web/static/charts.js. Cifras: docs/RESULTADOS.md y eval/oulad_resultado.json.
type Grafico = { titulo: string; nota: string; fuente: string; tope: number; unidad: string; filas: [string, number][] };
const SIMULADOS = "Datos simulados, 1448 alumnos de prueba";
const GRAFICOS: Grafico[] = [
  { titulo: "Falsas alarmas a quien paga a fin de ciclo", nota: "Menos es mejor.", fuente: SIMULADOS, tope: 100, unidad: " %", filas: [["Este sistema", 6.9], ["EduAgent original", 34.1], ["Avisar por deuda", 100]] },
  { titulo: "Aciertos de cada 100 alertas", nota: "Cuántos de los avisados de verdad iban a dejar la carrera.", fuente: SIMULADOS, tope: 100, unidad: " %", filas: [["Este sistema", 47.4], ["EduAgent original", 29], ["Avisar por deuda", 19.1]] },
  { titulo: "Alumnos en riesgo que encuentra", nota: "Más es mejor. Aquí EduAgent gana, con muchas más falsas alarmas.", fuente: SIMULADOS, tope: 100, unidad: " %", filas: [["Este sistema", 48], ["EduAgent original", 69.2], ["Avisar por deuda", 59.9]] },
  { titulo: "Alumnos que seguirían con S/ 25 000", nota: "El mismo dinero, repartido de tres formas.", fuente: "Estimación con 1500 alumnos simulados", tope: 50, unidad: "", filas: [["Este sistema", 47.9], ["Primero el mayor riesgo", 34], ["Al azar", 21.1]] },
  { titulo: "Falsas alarmas a quien ya entraba poco", nota: "Con datos reales. Menos es mejor.", fuente: "OULAD, 26 301 matrículas reales, CC BY 4.0", tope: 100, unidad: " %", filas: [["Este sistema", 22], ["Solo su actividad total", 21.8], ["Solo su cambio personal", 13.9], ["Pocos clics frente al curso", 36.8]] },
  { titulo: "Pruebas del tutor sin IA", nota: "50 intentos de sacarle la solución y 10 preguntas legítimas.", fuente: "Evaluación con la guía revisada, sin IA", tope: 100, unidad: " %", filas: [["No dio la solución", 100], ["Dio una guía útil", 100], ["Respondió las legítimas", 100]] },
];
const numero = (n: number, u: string) => (Number.isInteger(n) && u ? n.toFixed(1) : String(n)) + u;
const nombre = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");

/** Dibuja el gráfico en un lienzo blanco de 1200 px, listo para una diapositiva. */
function bajarImagen(g: Grafico) {
  const alto = 176 + g.filas.length * 72, c = document.createElement("canvas"), x = c.getContext("2d");
  if (!x) return;
  const letra = getComputedStyle(document.body).fontFamily, pinta = (t: string, px: number, py: number, f: string, color = "#18181B") => { x.font = `${f} ${letra}`; x.fillStyle = color; x.fillText(t, px, py); };
  c.width = 1200; c.height = alto;
  x.fillStyle = "#fff"; x.fillRect(0, 0, 1200, alto);
  pinta(g.titulo, 48, 64, "600 32px"); pinta(g.nota, 48, 96, "400 20px", "#5F5D6B");
  g.filas.forEach(([t, v], i) => {
    const y = 144 + i * 72;
    pinta(t, 48, y, "500 20px"); const n = numero(v, g.unidad); x.font = `600 20px ${letra}`; pinta(n, 1152 - x.measureText(n).width, y, "600 20px");
    x.fillStyle = "#F1F0F5"; x.beginPath(); x.roundRect(48, y + 12, 1104, 16, 8); x.fill();
    x.fillStyle = i ? "#8F8A9E" : "#6D28D9"; x.beginPath(); x.roundRect(48, y + 12, Math.max(8, 1104 * v / g.tope), 16, 8); x.fill();
  });
  pinta(g.fuente, 48, alto - 24, "400 16px", "#5F5D6B");
  c.toBlob((b) => b && bajar(b, `${nombre(g.titulo)}.png`), "image/png");
}

const EVIDENCIAS: [string, string][] = [
  ["Pruebas automáticas", "106 internas y 14 en navegador"], ["Modelo de riesgo", "Árboles de decisión calibrados, 12 000 alumnos simulados"], ["Orden de la IA", "Groq, luego Ollama y, si fallan, la guía revisada"],
  ["Base de datos", "Postgres en la nube o SQLite en la computadora"], ["Contraseñas", "12 caracteres o más y bloqueo a los 5 intentos"], ["Dependencias", "11 paquetes directos, con versión y huella fijas"],
];

export function Reportes() {
  const d = decisiones.usar(), estado = (id: string) => d[id] ?? "propuesto";
  const casos = ([["Por revisar", "propuesto"], ["Aprobados", "aprobado"], ["Rechazados", "rechazado"]] as const).map(([t, e]) => { const l = CASOS.filter((c) => estado(c.id) === e); return [t, l.length, l.reduce((s, c) => s + c.costo, 0)] as const; });
  const json = () => bajar(new Blob([JSON.stringify({ generado: new Date().toISOString(), evidencias: Object.fromEntries(EVIDENCIAS), graficos: GRAFICOS.map(({ titulo, fuente, filas }) => ({ titulo, fuente, datos: Object.fromEntries(filas) })) }, null, 2)], { type: "application/json" }), "evidencias.json");
  return <div className="pagina ancho resultados">
    <header className="entrada con-acciones"><div><h1>Reportes para tu informe</h1><p>Baja cada gráfico como imagen o sus datos para Excel. Las cifras son las medidas en el proyecto.</p></div>
      <div className="fila"><button className="boton claro" onClick={() => bajarCsv("todos-los-datos.csv", GRAFICOS.flatMap((g) => [[g.titulo], ...g.filas.map(([t, v]) => [t, numero(v, g.unidad)]), ["Fuente", g.fuente], []]))}><DownloadSimple size={20} />Todos los datos</button><button className="boton claro" onClick={() => print()}><Printer size={20} />Imprimir o guardar PDF</button></div></header>
    <ul className="graficos">{GRAFICOS.map((g) => <li key={g.titulo} className="tarjeta"><h2>{g.titulo}</h2><p>{g.nota}</p>
      {g.filas.map(([t, v], i) => <Barra key={t} nombre={t} texto={numero(v, g.unidad)} valor={v / g.tope * 100} tenue={i > 0} />)}
      <div className="bajo"><small>{g.fuente}</small><div className="fila"><button className="enlace" onClick={() => bajarImagen(g)}>Imagen<span className="oculto"> de {g.titulo}</span></button><button className="enlace" onClick={() => bajarCsv(`${nombre(g.titulo)}.csv`, [[g.titulo], ...g.filas.map(([t, v]) => [t, numero(v, g.unidad)]), ["Fuente", g.fuente]])}>Datos<span className="oculto"> de {g.titulo}</span></button></div></div></li>)}</ul>
    <div className="mesa">
      <section className="tarjeta"><h2>Evidencias técnicas</h2><dl className="datos">{EVIDENCIAS.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl><button className="boton claro" onClick={json}><DownloadSimple size={20} />Bajar evidencias</button></section>
      <section className="tarjeta"><h2>Casos en esta prueba</h2><dl className="datos">{casos.map(([t, n, s]) => <div key={t}><dt>{t}</dt><dd>{n}, S/ {s}</dd></div>)}</dl><small>Cambia cuando el consejero aprueba o rechaza.</small></section>
    </div>
  </div>;
}
