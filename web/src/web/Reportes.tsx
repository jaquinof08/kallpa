import { DownloadSimple, Printer } from "@phosphor-icons/react";
import { usePide } from "./api";
import { bajar, bajarCsv } from "./bajar";
import { graficos, miles, type Evaluacion, type Grafico } from "./cifras";
import { Barra, cuando, Espera, soles } from "./piezas";

type Estados = Partial<Record<"propuesto" | "aprobado" | "rechazado", number>>;
type Reporte = {
  generado: string; evaluacion: Evaluacion;
  vivo: { alumnos: number; con_alerta: number; riesgo_histograma: { desde: number; alumnos: number }[]; casos_por_estado: Estados; soles_por_estado: Estados; presupuesto: number };
  evidencias: { version: string; base_de_datos: { tipo: string }; ia: { cadena: string[]; groq_configurado: boolean; modelo: string }; pruebas: { internas: number; navegador: number }; entrenamiento: { filas_entrenamiento: number } | null };
};
const IA: Record<string, string> = { groq: "Groq", ollama: "Ollama", offline: "guía revisada" };
const numero = (n: number, u: string) => (u === " %" ? n.toFixed(1) : u === "" && !Number.isInteger(n) ? n.toFixed(1) : miles(n)) + u;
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
    if (v > 0) { x.fillStyle = i ? "#8F8A9E" : "#6D28D9"; x.beginPath(); x.roundRect(48, y + 12, Math.max(8, 1104 * v / g.tope), 16, 8); x.fill(); }
  });
  pinta(g.fuente, 48, alto - 24, "400 16px", "#5F5D6B");
  c.toBlob((b) => b && bajar(b, `${nombre(g.titulo)}.png`), "image/png");
}
const enCsv = (g: Grafico) => [[g.titulo], ...g.filas.map(([t, v]) => [t, numero(v, g.unidad)]), ["Fuente", g.fuente], []];

export function Reportes() {
  const { datos: r, error, cargar } = usePide<Reporte>("/api/admin/reporte");
  if (!r) return <div className="pagina ancho"><header className="entrada"><h1>Reportes para tu informe</h1></header><Espera error={error} reintentar={cargar} /></div>;
  const { vivo, evidencias: ev } = r, riesgo = [0, 20, 40, 60, 80].map((d): [string, number] => [`De ${d} a ${d + 20} %`, vivo.riesgo_histograma.filter((b) => b.desde >= d && b.desde < d + 20).reduce((s, b) => s + b.alumnos, 0)]);
  const lista: Grafico[] = [...graficos(r.evaluacion), { titulo: "Riesgo de los alumnos en la base", nota: `${vivo.con_alerta} de ${miles(vivo.alumnos)} tienen una alerta hoy.`, fuente: "Base de datos de esta demostración, alumnos simulados", tope: Math.max(...riesgo.map(([, n]) => n), 1), unidad: " alumnos", filas: riesgo }];
  const casos = ([["Por revisar", "propuesto"], ["Aprobados", "aprobado"], ["Rechazados", "rechazado"]] as const).map(([t, e]) => [t, vivo.casos_por_estado[e] ?? 0, vivo.soles_por_estado[e] ?? 0] as const);
  const evidencias: [string, string][] = [
    ["Pruebas automáticas", `${ev.pruebas.internas} internas y ${ev.pruebas.navegador} en navegador`], ["Modelo de riesgo", `Árboles de decisión calibrados${ev.entrenamiento ? `, ${miles(ev.entrenamiento.filas_entrenamiento)} filas` : ""}`], ["Orden de la IA", ev.ia.cadena.map((c) => IA[c] ?? c).join(", luego ")],
    ["Modelo de lenguaje", ev.ia.groq_configurado ? ev.ia.modelo : "Sin conectar"], ["Base de datos", ev.base_de_datos.tipo], ["Contraseñas", "12 caracteres o más y bloqueo a los 5 intentos"], ["Versión", ev.version],
  ];
  const json = () => bajar(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }), "evidencias.json");
  return <div className="pagina ancho resultados">
    <header className="entrada con-acciones"><div><h1>Reportes para tu informe</h1><p>Baja cada gráfico como imagen o sus datos para Excel. Generado el {cuando(r.generado)}.</p></div>
      <div className="fila"><button className="boton claro" onClick={() => bajarCsv("todos-los-datos.csv", lista.flatMap(enCsv))}><DownloadSimple size={20} />Todos los datos</button><button className="boton claro" onClick={() => print()}><Printer size={20} />Imprimir o guardar PDF</button></div></header>
    {lista.length === 1 && <p className="nota-prueba">Faltan los gráficos de la evaluación: se crean al publicar el sistema o con python -m kallpa.cli evaluate.</p>}
    <ul className="graficos">{lista.map((g) => <li key={g.titulo} className="tarjeta"><h2>{g.titulo}</h2><p>{g.nota}</p>
      {g.filas.map(([t, v], i) => <Barra key={t} nombre={t} texto={numero(v, g.unidad)} valor={v / g.tope * 100} tenue={i > 0} />)}
      <div className="bajo"><small>{g.fuente}</small><div className="fila"><button className="enlace" onClick={() => bajarImagen(g)}>Imagen<span className="oculto"> de {g.titulo}</span></button><button className="enlace" onClick={() => bajarCsv(`${nombre(g.titulo)}.csv`, enCsv(g))}>Datos<span className="oculto"> de {g.titulo}</span></button></div></div></li>)}</ul>
    <div className="mesa">
      <section className="tarjeta"><h2>Evidencias técnicas</h2><dl className="datos">{evidencias.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl><button className="boton claro" onClick={json}><DownloadSimple size={20} />Bajar evidencias</button></section>
      <section className="tarjeta"><h2>Casos y gasto</h2><dl className="datos">{casos.map(([t, n, s]) => <div key={t}><dt>{t}</dt><dd>{n}, {soles(s)}</dd></div>)}<div><dt>Presupuesto del ciclo</dt><dd>{soles(vivo.presupuesto)}</dd></div></dl><small>Cambia cuando el consejero aprueba o rechaza.</small></section>
    </div>
  </div>;
}
