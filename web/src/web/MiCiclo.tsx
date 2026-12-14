import { useState } from "react";
import { HandHeart } from "@phosphor-icons/react";
import { api, usePide } from "./api";
import { NOMBRES, pedirApoyo } from "./Apoyos";
import { codigo, consulta } from "./estado";
import { Foto } from "./Foto";
import { Pestanas } from "./Pestanas";
import { Barra, Espera } from "./piezas";
import { sesion } from "./sesion";

export type Resumen = {
  estudiante_id: string; carrera: string; ciclo: number; semana: number; primer_ciclo: boolean; creditos: [number, number]; pendientes: { tipo: string; mensaje: string }[];
  checkin_pendiente: boolean; checkin_respuesta: keyof typeof DIJISTE | null; apoyo_aprobado: { nombre: string; que_es: string } | null; bienvenida: boolean;
  medidas: { nombre: string; costumbre: number; ahora: number }[]; apoyos_pedidos: string[];
};
const ORDINAL = ["", "primer", "segundo", "tercer", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo", "undécimo", "duodécimo"];
// Plazos del ciclo: docs_uni/pagos.md y matricula.md.
const PLAZOS = [
  { n: 3, titulo: "Primera cuota", texto: "Se paga en Tesorería o en el campus virtual." },
  { n: 7, titulo: "Segunda cuota", texto: "Se paga en Tesorería o en el campus virtual." },
  { n: 10, titulo: "Último día para retirarte de un curso", texto: "Hasta el domingo. El curso no cuenta como desaprobado ni afecta tu promedio.", accion: "Ver cómo se pide", pregunta: "¿Hasta cuándo puedo retirarme de un curso?" },
  { n: 11, titulo: "Último día para fraccionar tus pagos", texto: "Hasta el viernes, en Bienestar o en Tesorería. Esta semana también vence la tercera cuota.", accion: "Ver cómo se pide", pregunta: "¿Cómo puedo fraccionar mis pagos?" },
  { n: 12, titulo: "Cierra la prematrícula", texto: "Hasta el viernes, en el campus virtual. Si no la haces, igual puedes matricularte después, pero con menos horarios.", accion: "Ver qué necesito", pregunta: "¿Cómo hago la prematrícula?" },
  { n: 15, titulo: "Vence la última cuota", texto: "Puedes pagar todo al final del ciclo. Si queda una deuda, no podrás matricularte en el siguiente.", accion: "Ver opciones", pregunta: "¿Qué pasa si tengo una deuda al matricularme?" },
];
const CHECKIN = [["bien", "Voy bien"], ["ayuda", "Me vendría bien ayuda"], ["hablar", "Quiero hablar con alguien"]] as const;
const DIJISTE = { bien: "Nos contaste que vas bien. Si algo cambia, aquí estamos.", ayuda: "Nos contaste que te vendría bien ayuda. Una persona revisará tu caso.", hablar: "Pediste hablar con alguien. Una persona de Bienestar te contactará." };

function Preguntar({ r }: { r: Resumen }) {
  const [dicho, setDicho] = useState(r.checkin_respuesta ? DIJISTE[r.checkin_respuesta] : ""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [cambia, setCambia] = useState(false);
  const responder = async (respuesta: string) => {
    setOcupado(true); setError("");
    try { setDicho((await api<{ mensaje: string }>("/api/alumno/checkin", { respuesta })).mensaje); setCambia(false); } catch (e) { setError((e as Error).message); }
    setOcupado(false);
  };
  if (!dicho && !r.checkin_pendiente) return null;
  return <section className="tarjeta preguntar"><h2>¿Cómo te sientes?</h2><p>Queremos preguntarte a ti primero cómo va tu ciclo.</p>
    <div aria-live="polite">{dicho && !cambia ? <p>{dicho} <button className="enlace" onClick={() => setCambia(true)}>Cambiar mi respuesta</button></p>
      : <div className="opciones">{CHECKIN.map(([id, t]) => <button key={id} className="boton claro" disabled={ocupado} onClick={() => responder(id)}>{t}</button>)}</div>}</div>
    <p className="error" role="alert">{error}</p>
    <small>Si te sientes muy mal, llama gratis a la <a href="tel:113">Línea 113, opción 5</a>.</small></section>;
}

export function MiCiclo() {
  const { datos: r, error, cargar } = usePide<Resumen>("/api/alumno/resumen"), yo = sesion.usar(), mio = codigo.usar(), [v, setV] = useState<"viene" | "paso" | "apoyos">("viene"), [falla, setFalla] = useState("");
  if (!r) return <div className="pagina ancho"><header className="entrada"><h1>Hola, {yo?.username}</h1></header><Espera error={error} reintentar={cargar} /></div>;
  const cancelar = async (id: string) => { setFalla(""); try { await pedirApoyo(id, false); await cargar(); } catch (e) { setFalla((e as Error).message); } };
  const plazos = v === "viene" ? PLAZOS.filter((s) => s.n > r.semana) : PLAZOS.filter((s) => s.n <= r.semana).reverse();
  const [hechos, total] = r.creditos;
  return <div className="pagina ancho">
    <header className="entrada"><h1>Hola, {yo?.username}</h1><p>{r.carrera}, {ORDINAL[r.ciclo] ?? r.ciclo} ciclo. Vas en la semana {r.semana} de 16. Tu código es {r.estudiante_id}.</p></header>
    <div className="mesa">
      <div className="columna">
        <section className="seguir"><Foto foto="laptops" pos={[0.12, 0.45]} /><div>{mio.trim() ? <><h2>Sigue con tu código</h2><p>Lo último que pegaste en el tutor.</p><pre aria-label="Tu código"><code>{mio.split("\n").slice(0, 6).join("\n")}</code></pre></> : <><h2>¿Qué ejercicio no te sale?</h2><p className="aire">Cuéntaselo al tutor o pega tu código, aunque esté incompleto. Te lleva paso a paso, sin darte la solución.</p></>}<a className="boton" href="#/tutor">Abrir el tutor</a></div></section>
        {r.apoyo_aprobado && <section className="tarjeta aprobado"><HandHeart size={24} /><div><h2>Te aprobaron: {r.apoyo_aprobado.nombre}</h2><p>{r.apoyo_aprobado.que_es} Puedes decir que no, sin dar explicaciones.</p></div></section>}
        {r.pendientes.length > 0 && <section><h2 className="subtitulo">Tus pendientes</h2><ul className="filas">{r.pendientes.map((p) => <li key={p.tipo}><div><p className="pendiente">{p.mensaje}</p></div>{p.tipo === "bienvenida" && <a className="enlace" href="#/bienvenida">Leer las historias</a>}</li>)}</ul></section>}
        <section><h2 className="subtitulo separado">Tu ciclo</h2>
          <Pestanas nombre="Tu ciclo" opciones={[["viene", "Lo que viene"], ["paso", "Lo que pasó"], ["apoyos", "Mis pedidos", r.apoyos_pedidos.length]] as const} valor={v} cambiar={setV}>
            {v === "apoyos" ? r.apoyos_pedidos.length ? <ul className="filas">{r.apoyos_pedidos.map((id) => <li key={id}><div><h3>{NOMBRES[id]}</h3><p>En revisión. Una persona te responderá.</p></div><button className="enlace" onClick={() => cancelar(id)}>Cancelar<span className="oculto"> {NOMBRES[id]}</span></button></li>)}</ul> : <div className="vacio"><p>No tienes pedidos en revisión.</p><a className="boton" href="#/apoyos">Ver los apoyos</a></div>
              : <ul className="filas">{plazos.map((s) => <li key={s.n}><span className={`semana${v === "viene" ? " plazo" : ""}`}><small>Semana</small>{s.n}</span><div><h3>{s.titulo}</h3><p>{s.texto}</p></div>{v === "viene" && s.accion && <a className="enlace" href="#/asistente" onClick={() => consulta.poner({ modo: "asistente", texto: s.pregunta })}>{s.accion}</a>}</li>)}</ul>}
          </Pestanas><p className="error" role="alert">{falla}</p></section>
      </div>
      <aside className="columna">
        <section className="tarjeta"><h2>Cómo vas este ciclo</h2>
          <Barra nombre="Créditos aprobados" texto={`${hechos} de ${total}`} valor={hechos / total * 100} />
          {r.medidas.map((m) => <div key={m.nombre} className="medidas"><p>{m.nombre}</p><Barra nombre={r.primer_ciclo ? "Promedio de tu carrera" : "Tu costumbre"} texto={`${m.costumbre} %`} valor={m.costumbre} tenue /><Barra nombre="Ahora" texto={`${m.ahora} %`} valor={m.ahora} hoy={m.ahora < m.costumbre - 5} /></div>)}</section>
        <Preguntar r={r} />
      </aside>
    </div>
  </div>;
}
