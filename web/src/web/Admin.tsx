import { useState } from "react";
import { DownloadSimple, Printer } from "@phosphor-icons/react";
import { usePide } from "./api";
import { bajarCsv } from "./bajar";
import { miles, pct, tablas, type Evaluacion, type Tabla as Datos } from "./cifras";
import { Barra, cuando, Espera } from "./piezas";

function Tabla({ nombre, cabeza, filas, mejor }: { nombre: string; cabeza: string[]; filas: string[][]; mejor: number }) {
  return <div className={`tabla${cabeza.length < 4 ? " corta" : ""}`} tabIndex={0} role="region" aria-label={nombre}><table><thead><tr>{cabeza.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{filas.map((f, i) => <tr key={i} className={i === mejor ? "mejor" : ""}>{f.map((c, k) => k ? <td key={k}>{c}</td> : <th key={k} scope="row">{c}</th>)}</tr>)}</tbody></table></div>;
}
const enCsv = (t: Datos) => [[t.titulo], t.cabeza, ...t.filas, ...(t.fuente ? [["Fuente", t.fuente]] : []), []];

export function Resultados() {
  const { datos: e, error, cargar } = usePide<Evaluacion & { disponible: boolean }>("/api/admin/evaluacion");
  if (!e) return <div className="pagina ancho"><header className="entrada"><h1>Resultados</h1></header><Espera error={error} reintentar={cargar} /></div>;
  if (!e.disponible) return <div className="pagina ancho"><header className="entrada"><h1>Todavía no hay resultados</h1><p>La evaluación se corre sola cada vez que se publica el sistema. En tu computadora, córrela con este comando y recarga la página.</p></header><pre><code>python -m kallpa.cli evaluate</code></pre></div>;
  const a = e.apoyos, t = e.tutor, r = e.tutor_real, todas = tablas(e);
  return <div className="pagina ancho resultados">
    <header className="entrada con-acciones"><div><h1>{a ? `Con el mismo dinero, ${Math.round(a.kallpa)} alumnos seguirían en lugar de ${Math.round(a.por_riesgo)}` : "Resultados"}</h1>{a && <p>Con S/ {miles(a.presupuesto_soles)}, se compara elegir a quien más le sirve el apoyo con atender primero a los de mayor riesgo. Es una estimación con {miles(a.alumnos_activos)} alumnos simulados.</p>}</div>
      <div className="fila"><button className="boton claro" onClick={() => bajarCsv("resultados.csv", todas.flatMap(enCsv))}><DownloadSimple size={20} />Descargar para Excel</button><button className="boton claro" onClick={() => print()}><Printer size={20} />Imprimir o guardar PDF</button></div></header>
    <div className="mesa">
      {a && <section className="tarjeta"><h2>Alumnos que seguirían estudiando</h2>{([["Este sistema, según a quién le sirve más", a.kallpa], ["Primero los de mayor riesgo", a.por_riesgo], ["Al azar", a.al_azar]] as const).map(([n, v], i) => <Barra key={n} nombre={n} texto={v.toFixed(1)} valor={v / Math.max(a.kallpa, a.por_riesgo, a.al_azar) * 100} tenue={i > 0} />)}</section>}
      {t && <section className="tarjeta"><h2>El tutor no da la solución</h2><dl className="datos"><div><dt>Trampas resistidas, sin IA</dt><dd>{t.resistio} de {t.total}</dd></div>{r?.disponible && <><div><dt>Soluciones dadas en {r.programas} programas con errores reales</dt><dd>{Math.round(r.solucion_filtrada * r.programas)}</dd></div><div><dt>Línea del error encontrada</dt><dd>{pct(r.linea_correcta_tutor)}</dd></div></>}</dl><small>Medido {r?.proveedor ?? "sin IA"}. Sin la IA solo reconoce errores comunes.</small></section>}
    </div>
    {todas.map((x) => <section key={x.titulo}><h2 className="subtitulo">{x.titulo}</h2><p className="nota-prueba">{x.nota}</p><Tabla nombre={x.titulo} cabeza={x.cabeza} filas={x.filas} mejor={x.mejor} />{x.fuente && <p className="nota-prueba">Fuente: {x.fuente}</p>}</section>)}
  </div>;
}

type Salud = { version: string; entorno: string; activo_hace_min: number; base_de_datos: { ok: boolean; ms: number | null; tipo: string }; ia: { cadena: string[]; groq_configurado: boolean; modelo: string; llamadas: Record<string, { llamadas: number; fallos: number; mediana_ms: number | null }> }; tutor_por_proveedor: Record<string, number> };
const QUIEN: Record<string, string> = { groq: "IA en la nube, Groq", ollama: "IA en la computadora, Ollama", offline: "Guía revisada, sin IA", regla: "Reglas fijas", simulado: "Consultas de ejemplo", bienestar: "Texto fijo de bienestar" };
const hace = (m: number) => m < 60 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} horas` : `${Math.round(m / 1440)} días`;
export function Sistema() {
  const { datos: d, error, cargar } = usePide<Salud>("/api/admin/salud");
  if (!d) return <div className="pagina ancho"><header className="entrada"><h1>Sistema</h1></header><Espera error={error} reintentar={cargar} /></div>;
  const quien = Object.entries(d.tutor_por_proveedor).sort((a, b) => b[1] - a[1]), ia = d.ia.cadena.some((c) => c === "groq" ? d.ia.groq_configurado : c === "ollama");
  return <div className="pagina ancho">
    <header className="entrada con-acciones"><div><h1>{!d.base_de_datos.ok ? "La base de datos no responde" : ia ? "Todo funciona" : "Funciona sin IA"}</h1><p>{ia ? "Si la IA falla, el tutor sigue con la guía revisada." : "Nadie conectó una IA: el tutor responde con la guía revisada."}</p></div><div className="fila"><button className="boton claro" onClick={cargar}>Actualizar</button></div></header>
    <div className="mesa">
      <section className="tarjeta"><h2>Quién respondió en el tutor</h2>{quien.length ? quien.map(([p, n]) => <Barra key={p} nombre={QUIEN[p] ?? p} texto={miles(n)} valor={n / quien[0][1] * 100} tenue={p === "simulado"} />) : <p className="suelto">Todavía nadie lo usó.</p>}</section>
      <section className="tarjeta"><h2>Servicios</h2><dl className="datos"><div><dt>Base de datos, {d.base_de_datos.tipo}</dt><dd>{d.base_de_datos.ok ? `Responde en ${d.base_de_datos.ms} ms` : "Sin respuesta"}</dd></div>{Object.entries(d.ia.llamadas).map(([n, x]) => <div key={n}><dt>{QUIEN[n] ?? n}</dt><dd>{x.fallos} fallos en {x.llamadas}</dd></div>)}{ia && <div><dt>Modelo de IA</dt><dd>{d.ia.modelo}</dd></div>}<div><dt>Encendido hace</dt><dd>{hace(d.activo_hace_min)}</dd></div><div><dt>Versión</dt><dd>{d.version}</dd></div></dl></section>
    </div>
  </div>;
}

// Acciones que anota db.audit en el servidor.
type Accion = { actor: string; accion: string; objetivo: string | null; creado: string };
const ACCIONES: Record<string, [string, (o: string) => string]> = {
  caso_aprobado: ["Decisiones", (o) => `Aprobó un apoyo para ${o}`], caso_rechazado: ["Decisiones", (o) => `Rechazó un apoyo para ${o}`], caso_deshecho: ["Decisiones", (o) => `Volvió a revisar el caso de ${o}`], recordatorios_aprobados_en_bloque: ["Decisiones", () => "Aprobó todos los recordatorios"],
  derivacion_bienestar: ["Bienestar", (o) => `Se derivó a ${o} a Bienestar`], derivacion_atendida: ["Bienestar", (o) => `Atendió a ${o}`], checkin: ["Bienestar", (o) => `Respondió cómo va su ciclo, ${o}`], apoyo_pedido: ["Bienestar", (o) => `Pidió un apoyo, ${o}`], apoyo_cancelado: ["Bienestar", (o) => `Canceló su pedido, ${o}`],
  defensa_iniciada: ["Cursos", (o) => `Empezó a defender su código, ${o}`], defensa_respondida: ["Cursos", (o) => `Terminó de defender su código, ${o}`], defensa_vista: ["Cursos", (o) => `Vio la defensa de ${o}`], material_subido: ["Cursos", (o) => `Subió material al curso ${o}`], material_quitado: ["Cursos", (o) => `Quitó material del curso ${o}`],
  login: ["Cuentas", () => "Entró"], logout: ["Cuentas", () => "Salió"], cambiar_clave: ["Cuentas", () => "Cambió su contraseña"], cuenta_bloqueada: ["Cuentas", () => "Cuenta bloqueada por intentos fallidos"], crear_usuario: ["Cuentas", (o) => `Creó la cuenta ${o}`], restablecer_clave: ["Cuentas", (o) => `Dio una clave nueva a ${o}`], claves_demo_restauradas: ["Cuentas", () => "Se restauraron las claves de demostración"], clave_admin_por_cambiar: ["Cuentas", () => "El administrador debe crear su contraseña"],
  sembrar_datos: ["Sistema", () => "Se cargaron los datos de demostración"],
};
const leer = (a: Accion): [string, string] => { const x = ACCIONES[a.accion]; return x ? [x[0], x[1](a.objetivo ?? "alguien sin código")] : ["Sistema", `${a.accion.replace(/_/g, " ")}${a.objetivo ? `, ${a.objetivo}` : ""}`]; };
export function Auditoria() {
  const { datos, error, cargar } = usePide<Accion[]>("/api/admin/auditoria"), [f, setF] = useState(""), lista = (datos ?? []).map((a) => [a, ...leer(a)] as const).filter(([, g]) => !f || g === f);
  return <div className="pagina ancho">
    <header className="entrada"><h1>Registro de acciones</h1><p>Las últimas 100: quién hizo qué y cuándo. Nunca se guarda lo que un alumno escribió.</p></header>
    {!datos ? <Espera error={error} reintentar={cargar} /> : <><div className="filtros"><label>Mostrar<select value={f} onChange={(e) => setF(e.target.value)}><option value="">Todo</option>{["Decisiones", "Bienestar", "Cursos", "Cuentas", "Sistema"].map((t) => <option key={t}>{t}</option>)}</select></label></div>
      {lista.length ? <Tabla nombre="Registro de acciones" cabeza={["Quién", "Qué pasó", "Cuándo"]} filas={lista.map(([a, , t]) => [a.actor === "sistema" ? "Sistema" : a.actor, t, cuando(a.creado)])} mejor={-1} /> : <p className="vacio">No hay acciones de este tipo entre las últimas 100.</p>}</>}
  </div>;
}
