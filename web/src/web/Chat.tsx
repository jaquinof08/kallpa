import { useEffect, useRef, useState, type FormEvent } from "react";
import { FileCode, PaperPlaneRight } from "@phosphor-icons/react";
import { api } from "./api";
import { Foto } from "./Foto";
import { almacen, codigo, consulta } from "./estado";
import { Texto } from "./piezas";

export type Hallazgo = { linea: number; tipo: string; texto: string };
export type Respuesta = { respuesta: string; agente?: string; fuentes?: string[]; proveedor?: string; nivel?: number; paso?: string; silabo?: string; tema?: string; revision?: Hallazgo[]; ir_a_tutor?: boolean; aviso_bienestar?: boolean; aviso_a?: string; filtros?: { codigo_quitado?: number } };
type Msj = { de: "ia" | "yo"; t: string; codigo?: string; r?: Respuesta };
type Charla = { m: Msj[]; nivel: number; tema: string; silabo: string; espera: boolean };
export const PASOS = ["Diagnóstico", "Diseño", "Pregunta guía", "Pista", "Ejemplo parecido"];
const SIN_TEMA = ["fuera_de_tema", "fuera_del_material", "bienestar", "manipulacion"];
const NUEVA: Charla = { m: [], nivel: 0, tema: "", silabo: "", espera: false };
const DATOS = {
  tutor: { nombre: "Tutor", nota: "Te guía con el material de tu curso, pero no te da la solución.", foto: "laptops", pos: [0.12, 0.45] as [number, number], saludo: "¿Qué ejercicio tienes? Cuéntamelo en una frase o pega tu código.", sugeridas: ["¿Cómo recorro una lista?", "Dame una pista", "Dame un ejemplo"] },
  asistente: { nombre: "Asistente", nota: "Responde sobre trámites, pagos, becas y tu avance.", foto: "cafeteria", pos: [0.3, 0.5] as [number, number], saludo: "Hola. Pregúntame por un trámite, tu avance o cómo te sientes.", sugeridas: ["¿Cuántos créditos me faltan?", "¿Hasta cuándo puedo retirarme de un curso?", "¿Cómo puedo fraccionar mis pagos?", "¿A qué becas puedo postular?"] },
} as const;

/** Las conversaciones siguen ahí al cambiar de pantalla y se borran al salir. Hay una por curso. */
const charlas = almacen<Record<string, Charla>>({});
const llave = (modo: string, curso: string) => modo === "tutor" ? `tutor:${curso}` : modo;
const anotar = (k: string, f: (c: Charla) => Partial<Charla>) => { const c = charlas.leer()[k] ?? NUEVA; charlas.poner({ ...charlas.leer(), [k]: { ...c, ...f(c) } }); };

export async function decir(modo: "tutor" | "asistente", curso: string, texto: string, pegado = ""): Promise<Respuesta | null> {
  const k = llave(modo, curso);
  if (charlas.leer()[k]?.espera) return null;
  anotar(k, (c) => ({ espera: true, m: [...c.m, { de: "yo", t: texto, codigo: pegado || undefined }] }));
  const mio = charlas.leer()[k].m; // si la conversación se borra mientras esperamos, la respuesta se descarta
  let r: Respuesta;
  try { r = await api<Respuesta>(modo === "tutor" ? "/api/tutor/chat" : "/api/chat", modo === "tutor" ? { curso_id: curso, mensaje: texto, codigo: pegado } : { mensaje: texto }); }
  catch (e) { r = { respuesta: (e as Error).message }; }
  if (charlas.leer()[k]?.m !== mio) return null;
  anotar(k, (c) => ({ espera: false, m: [...c.m, { de: "ia", t: r.respuesta, r }], nivel: r.paso ? r.nivel ?? c.nivel : c.nivel, tema: r.tema && !SIN_TEMA.includes(r.tema) ? r.tema : c.tema, silabo: r.silabo || c.silabo }));
  return r;
}

function Pie({ r }: { r: Respuesta }) {
  const partes = [r.paso, ...(r.fuentes ?? []).map((f) => `Fuente: ${f.replace(/^\[|\]$/g, "")}`), r.silabo && `Sílabo: ${r.silabo}`, r.proveedor && (/groq|ollama/.test(r.proveedor) ? "Respuesta escrita con IA" : "Texto revisado, sin IA"), r.filtros?.codigo_quitado ? "Se quitó código para no darte la solución" : ""].filter(Boolean);
  return partes.length ? <small>{partes.join(". ")}.</small> : null;
}

export function Chat({ modo, curso = "" }: { modo: "tutor" | "asistente"; curso?: string }) {
  const d = DATOS[modo], k = llave(modo, curso), c = charlas.usar()[k] ?? NUEVA, mio = codigo.usar();
  const [texto, setTexto] = useState(""), [conCodigo, setConCodigo] = useState(false), lista = useRef<HTMLDivElement>(null), pendiente = consulta.usar();
  useEffect(() => { lista.current?.scrollTo(0, lista.current.scrollHeight); }, [c.m.length, c.espera]);
  // Pregunta que llega desde el buscador. Se quita antes de enviarla para no repetirla.
  useEffect(() => { const q = consulta.leer(); if (q?.modo === modo) { consulta.poner(null); decir(modo, curso, q.texto); } }, [pendiente]);
  const enviar = (e: FormEvent) => { e.preventDefault(); const t = texto.trim(); if (!t || c.espera) return; decir(modo, curso, t, conCodigo ? mio.trim() : ""); setTexto(""); setConCodigo(false); };
  const otro = async () => { await api("/api/tutor/nuevo", { curso_id: curso }).catch(() => null); anotar(k, () => NUEVA); };
  return <div className={`chat${modo === "asistente" ? " ancho" : ""}`}>
    <aside className="lateral"><div className="retrato"><Foto foto={d.foto} pos={[...d.pos]} /></div><div><h1>{d.nombre}</h1><p>{d.nota}</p>{modo === "tutor" ? <><ol className="cinco" aria-label="Los cinco pasos del tutor">{PASOS.map((p, i) => <li key={p} className={i + 1 < c.nivel ? "si" : ""} aria-current={i + 1 === c.nivel ? "step" : undefined}>{p}</li>)}</ol><dl className="memoria"><div><dt>Tema</dt><dd>{c.tema || "Por definir"}</dd></div>{c.silabo && <div><dt>En tu sílabo</dt><dd>{c.silabo}</dd></div>}</dl>{c.m.length > 0 && <button className="enlace" onClick={otro}>Empezar otro ejercicio</button>}</> : <p>¿Necesitas hablar con alguien? <a href="tel:113">Línea 113, opción 5</a></p>}</div></aside>
    <section className="conversacion" aria-label={`Conversación con ${d.nombre}`}>
      <div className="mensajes" ref={lista} role="log" tabIndex={0} aria-label="Mensajes">
        <div className="ia"><p>{d.saludo}</p></div>
        {c.m.map((x, i) => <div key={i} className={x.de}><span className="oculto">{x.de === "ia" ? d.nombre : "Tú"}: </span>{x.de === "ia" ? <Texto>{x.t}</Texto> : <p>{x.t}</p>}{x.codigo && <pre><code>{x.codigo}</code></pre>}
          {x.r?.aviso_bienestar && <p><b>Se avisó a {x.r.aviso_a || "Bienestar Universitario"}.</b></p>}{x.r?.ir_a_tutor && <a className="enlace" href="#/tutor">Ir al tutor</a>}{x.r && <Pie r={x.r} />}</div>)}
        {c.espera && <div className="ia escribiendo"><span className="oculto">Escribiendo</span><i /><i /><i /></div>}</div>
      <div className="sugerencias">{d.sugeridas.map((s) => <button key={s} disabled={c.espera} onClick={() => decir(modo, curso, s)}>{s}</button>)}</div>
      <form onSubmit={enviar}>
        {modo === "tutor" && mio.trim() && <button type="button" className="icono" aria-pressed={conCodigo} aria-label="Enviar también mi código" title="Enviar también mi código" onClick={() => setConCodigo(!conCodigo)}><FileCode size={20} /></button>}
        <input className="texto" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe un mensaje…" aria-label="Mensaje" maxLength={2000} />
        <button className="icono enviar" aria-label="Enviar" disabled={c.espera}><PaperPlaneRight size={20} weight="fill" /></button>
      </form>
    </section>
  </div>;
}
