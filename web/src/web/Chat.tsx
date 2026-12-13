import { useEffect, useRef, useState, type FormEvent } from "react";
import { PaperPlaneRight, Paperclip } from "@phosphor-icons/react";
import { Foto } from "./Foto";
import { consulta } from "./estado";
import { DE_MUESTRA, NUEVA, PASOS, SUGERIDAS, TEMAS, tutoria, type Sesion } from "./guia";
import { limpio, responder, SUGERENCIAS, type Respuesta } from "./responder";

type Msj = { de: "ia" | "yo"; t: string[]; codigo?: string; fuente?: string; origen?: Respuesta["origen"]; paso?: number; saludo?: boolean };
const ORIGEN = { persona: "Texto fijo de Bienestar, sin IA.", regla: "Respuesta fija, sin IA." };
const DATOS = {
  tutor: { nombre: "Tutor", nota: "Te guía con el material de tu curso, pero no te da la solución.", foto: "laptops", pos: [0.12, 0.45] as [number, number], inicio: [
    { de: "yo", t: ["Mi programa debe sumar los pares de una lista, pero siempre da un número muy bajo."] },
    { de: "ia", paso: 1, t: ["Vamos por partes. ¿Qué entra a tu programa y qué debería salir?", "Prueba con una lista corta, por ejemplo 2, 3 y 4."] },
    { de: "yo", t: ["Entra la lista 2, 3, 4 y debería salir 6. Me sale 4."] },
    { de: "ia", paso: 4, fuente: "Guía del curso, Bucles", t: ["Bien, ese 4 es una buena señal. Mira la línea total = 0 que está dentro del for.", "¿Qué le pasa a total en cada vuelta?"] }] as Msj[] },
  asistente: { nombre: "Asistente", nota: "Responde con los documentos de la universidad. Aquí, textos de ejemplo.", foto: "cafeteria", pos: [0.3, 0.5] as [number, number], inicio: [
    { de: "ia", saludo: true, t: ["Hola. Puedo ayudarte con pagos, matrícula, retiro de cursos y becas."] },
    { de: "yo", t: ["¿Hasta cuándo puedo fraccionar mis pagos?"] },
    { de: "ia", t: ["Hasta el viernes de la semana 11. Se pide en Bienestar o en Tesorería.", "No necesitas explicar detalles personales, solo llenar el formulario."], fuente: "Pagos, fraccionamiento" }] as Msj[] },
};

export function Chat({ modo }: { modo: "tutor" | "asistente" }) {
  const d = DATOS[modo];
  const [m, setM] = useState(d.inicio), [texto, setTexto] = useState(""), [espera, setEspera] = useState(false);
  const lista = useRef<HTMLDivElement>(null), [ses, setSes] = useState<Sesion>(DE_MUESTRA), pendiente = consulta.usar();
  useEffect(() => { lista.current?.scrollTo(0, lista.current.scrollHeight); }, [m]);
  const anota = (yo: string, ia: Respuesta, paso?: number) => { setM((x) => [...x, { de: "yo", t: [yo] }, { de: "ia", ...ia, paso }]); setEspera(!!ia.pregunta); };
  const decir = (yo: string) => {
    const comun = responder(yo, espera, modo === "tutor");
    if (comun) return anota(yo, comun);
    const [r, s] = tutoria(limpio(yo), yo, ses);
    setSes(s); anota(yo, r, r.origen ? undefined : s.nivel);
  };
  // Pregunta que llega desde el buscador. Se lee del almacén para no responderla dos veces.
  useEffect(() => { const c = consulta.leer(); if (c?.modo === modo) { consulta.poner(null); decir(c.texto); } }, [pendiente]);
  const enviar = (e: FormEvent) => { e.preventDefault(); const t = texto.trim(); if (!t) return; decir(t); setTexto(""); };
  const otro = () => { setSes(NUEVA); setEspera(false); setM([{ de: "ia", saludo: true, t: ["¿Qué ejercicio tienes? Cuéntamelo en una frase."] }]); };
  const tema = TEMAS[ses.tema];
  return <div className={`chat${modo === "asistente" ? " ancho" : ""}`}>
    <aside className="lateral"><div className="retrato"><Foto foto={d.foto} pos={d.pos} /></div><div><h1>{d.nombre}</h1><p>{d.nota}</p>{modo === "tutor" ? <><ol className="cinco" aria-label="Los cinco pasos del tutor">{PASOS.map((p, i) => <li key={p} className={i + 1 < ses.nivel ? "si" : ""} aria-current={i + 1 === ses.nivel ? "step" : undefined}>{p}</li>)}</ol><dl className="memoria"><div><dt>Tema</dt><dd>{tema?.nombre ?? "Por definir"}</dd></div>{tema && <div><dt>En tu sílabo</dt><dd>{tema.silabo}</dd></div>}</dl><button className="enlace" onClick={otro}>Empezar otro ejercicio</button></> : <p>¿Necesitas hablar con alguien? <a href="tel:113">Línea 113, opción 5</a></p>}</div></aside>
    <section className="conversacion" aria-label={`Conversación con ${d.nombre}`}>
      <div className="mensajes" ref={lista} role="log" tabIndex={0} aria-label="Mensajes">{m.map((x, i) => <div key={i} className={x.de}><span className="oculto">{x.de === "ia" ? d.nombre : "Tú"}: </span>{x.t.map((p) => <p key={p}>{p}</p>)}{x.codigo && <pre><code>{x.codigo}</code></pre>}{x.de === "ia" && !x.saludo && <small>{x.paso ? `${PASOS[x.paso - 1]}. ` : ""}{x.fuente && `Fuente: ${x.fuente}. `}{x.origen ? ORIGEN[x.origen] : "Texto revisado, sin IA."}</small>}</div>)}</div>
      <div className="sugerencias">{(modo === "tutor" ? SUGERIDAS : SUGERENCIAS).map((s) => <button key={s} onClick={() => decir(s)}>{s}</button>)}</div>
      <form onSubmit={enviar}>
        <label className="icono"><Paperclip size={20} /><input className="oculto" type="file" aria-label="Adjuntar un archivo" onChange={(e) => { const f = e.target.files?.[0]; if (f) anota(`Archivo: ${f.name}`, { t: ["En esta prueba todavía no leo archivos. Pega aquí la parte que quieras revisar."], origen: "regla" }); e.target.value = ""; }} /></label>
        <input className="texto" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe un mensaje…" aria-label="Mensaje" maxLength={2000} />
        <button className="icono enviar" aria-label="Enviar"><PaperPlaneRight size={20} weight="fill" /></button>
      </form>
    </section>
  </div>;
}
