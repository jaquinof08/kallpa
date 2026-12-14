import { useState } from "react";
import { Check, UserCircle } from "@phosphor-icons/react";
import { Pestanas } from "./Pestanas";
import { Foto } from "./Foto";
import { Becas } from "./Becas";
import { api, usePide } from "./api";
import type { Resumen } from "./MiCiclo";
import { Espera } from "./piezas";

// Textos: docs_uni/mentoria.md, microayudas.md, bienvenida.md, bienestar.md y chat/becas.py de KALLPA.
type Apoyo = { id: string; grupo: "estudio" | "dinero" | "personas"; nombre: string; texto: string; para: string; foto: string; pos: [number, number] };
export const APOYOS: Apoyo[] = [
  { id: "mentoria", grupo: "estudio", nombre: "Mentoría", texto: "Un tutor o un alumno de ciclos superiores te acompaña. Cada semana revisan tus metas y cómo organizas tu tiempo.", para: "Cualquier alumno. Es gratis.", foto: "amarillo", pos: [0.5, 0.4] },
  { id: "microayuda", grupo: "dinero", nombre: "Microayuda", texto: "Cubre una deuda pequeña que te impediría matricularte. No es un préstamo: no se devuelve.", para: "Promedio aprobatorio y una deuda que bloquea tu matrícula.", foto: "arcos", pos: [0.5, 0.5] },
  { id: "orientacion", grupo: "personas", nombre: "Orientación psicológica", texto: "Conversas con una persona de Bienestar. Es confidencial, salvo que haya riesgo para una vida.", para: "Cualquier alumno. Es gratis.", foto: "mochila", pos: [0.5, 0.55] },
  { id: "socioeconomica", grupo: "dinero", nombre: "Beca Socioeconómica", texto: "Rebaja tu pensión según una evaluación social. Bienestar responde en unas dos semanas.", para: "Promedio de 11 o más y matrícula vigente.", foto: "cafeteria", pos: [0.2, 0.5] },
  { id: "bienvenida", grupo: "personas", nombre: "Bienvenida", texto: "Una actividad corta con historias de alumnos mayores. Casi todos dudaron al inicio de si encajaban.", para: "Primer y segundo ciclo.", foto: "grupo", pos: [0.5, 0.85] },
];
const FILTROS = [["todos", "Todos"], ["estudio", "Estudio"], ["dinero", "Dinero"], ["personas", "Personas"]] as const;
export const NOMBRES: Record<string, string> = Object.fromEntries(APOYOS.map((a) => [a.id, a.nombre]));
export const pedirApoyo = (apoyo: string, pedir: boolean) => api("/api/alumno/apoyos", { apoyo, pedir });
const GRUPO = { estudio: "Estudio", dinero: "Dinero", personas: "Personas" };

/** Sin `pedidos` es solo la vitrina de la portada: pedir lleva a la pantalla del alumno. */
export function ListaApoyos({ pedidos, alternar }: { pedidos?: string[]; alternar?: (id: string, pedir: boolean) => void }) {
  const [f, setF] = useState<(typeof FILTROS)[number][0]>("todos");
  const lista = APOYOS.filter((a) => f === "todos" || a.grupo === f);
  return <>
    <Pestanas nombre="Tipo de apoyo" opciones={FILTROS.map(([v, t]) => [v, t] as const)} valor={f} cambiar={setF}>
      <ul className={`lista-apoyos${f === "todos" ? " todos" : ""}`}>{lista.map((a) => {
        const pedido = pedidos?.includes(a.id);
        return <li key={a.id}>
          <Foto foto={a.foto} pos={a.pos} />
          <div><span className="etiqueta">{GRUPO[a.grupo]}</span><h3>{a.nombre}</h3><p>{a.texto}</p><p className="para"><UserCircle size={20} /><span className="oculto">Para quién: </span>{a.para}</p>
            <div className="pedir" aria-live="polite">{a.id === "bienvenida" ? <a className="boton" href="#/bienvenida">Leer las historias</a> : pedido ? <><span className="pedido"><Check size={16} weight="bold" />Pedido. Una persona lo revisará.</span><button className="enlace" onClick={() => alternar?.(a.id, false)}>Cancelar<span className="oculto"> {a.nombre}</span></button></> : pedidos ? <button className="boton" onClick={() => alternar?.(a.id, true)}>Pedir {a.nombre.toLowerCase()}</button> : <a className="boton" href="#/apoyos">Pedir {a.nombre.toLowerCase()}</a>}</div></div>
        </li>;
      })}</ul>
    </Pestanas>
    <p className="nota-prueba">Son apoyos de ejemplo. La universidad definiría los suyos. <a className="enlace" href="#/evidencia">En qué se basa cada apoyo</a></p>
  </>;
}

export function Apoyos() {
  const { datos, error, cargar } = usePide<Resumen>("/api/alumno/resumen"), [falla, setFalla] = useState("");
  const alternar = async (id: string, pedir: boolean) => { setFalla(""); try { await pedirApoyo(id, pedir); await cargar(); } catch (e) { setFalla((e as Error).message); } };
  return <div className="pagina ancho">
    <header className="entrada"><h1>Pide ayuda sin dar vueltas</h1><p>Elige un apoyo y pídelo. Tu pedido le llega al consejero y una persona te responde.</p></header>
    <p className="error" role="alert">{falla}</p>
    {datos ? <ListaApoyos pedidos={datos.apoyos_pedidos} alternar={alternar} /> : <Espera error={error} reintentar={cargar} />}
    <Becas />
    <section className="franja"><div><h2>¿Prefieres hablar con alguien ahora?</h2><p>La Línea 113 atiende gratis las 24 horas.</p></div><a className="boton" href="tel:113">Línea 113, opción 5</a></section>
  </div>;
}
