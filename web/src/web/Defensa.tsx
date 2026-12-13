import { useRef, useState, type FormEvent } from "react";
import { Editor } from "./Editor";
import { defendidos, YO } from "./estado";
import { evaluar, guardarCodigo, leerCodigo, NIVEL, preguntas, TIPOS, type Nivel } from "./revisar";

const ETAPAS = ["Tu código", "Tres preguntas", "Resultado"];
const VEREDICTO = {
  listo: ["Entiendes tu código", "Ya puedes entregar el ejercicio."],
  casi: ["Ya casi", "Repasa lo marcado y vuelve a defenderlo."],
  repasar: ["Todavía no", "Vuelve al tutor con estas preguntas y defiéndelo otra vez."],
};

export function Defensa() {
  const [etapa, setEtapa] = useState(0), [nombre, setNombre] = useState("Sumar los pares de una lista"), [codigo, setCodigo] = useState(leerCodigo);
  const [resp, setResp] = useState(["", "", ""]), [error, setError] = useState(""), titulo = useRef<HTMLHeadingElement>(null);
  const ir = (n: number) => { setError(""); setEtapa(n); scrollTo(0, 0); titulo.current?.focus({ preventScroll: true }); };
  const empezar = (e: FormEvent) => {
    e.preventDefault();
    if (nombre.trim().length < 3 || codigo.trim().length < 10) return setError("Escribe el nombre del ejercicio y pega tu código.");
    guardarCodigo(codigo); setResp(["", "", ""]); ir(1);
  };
  const enviar = (e: FormEvent) => { e.preventDefault(); if (resp.some((r) => r.trim().length < 3)) return setError("Responde las tres preguntas.");
    const r = evaluar(codigo, resp), nivel = ({ listo: "alta", casi: "media", repasar: "baja" } as const)[r.estado];
    defendidos.poner([{ id: YO, ejercicio: nombre.trim(), nivel, codigo, qa: preguntas(codigo).map((q, i): [string, string, Nivel] => [q, resp[i], r.notas[i].nivel]), nueva: true }, ...defendidos.leer()].slice(0, 5));
    ir(2);
  };
  const ev = etapa === 2 ? evaluar(codigo, resp) : null;
  return <div className="pagina ancho defensa">
    <header className="entrada"><h1 ref={titulo} tabIndex={-1}>{ev ? VEREDICTO[ev.estado][0] : "Defiende tu código"}</h1><p>{ev ? VEREDICTO[ev.estado][1] : "Antes de entregar, explica con tus palabras lo que escribiste. No es una nota: tu docente ve el resultado para saber en qué ayudarte."}</p></header>
    <ol className="etapas">{ETAPAS.map((t, i) => <li key={t} className={i < etapa ? "si" : ""} aria-current={i === etapa ? "step" : undefined}>{t}</li>)}</ol>
    {etapa === 0 ? <form className="tarjeta campos" onSubmit={empezar} noValidate>
      <label>Nombre del ejercicio<input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} /></label>
      <div><p className="rotulo">Tu código</p><Editor nombre="Tu código en Python" valor={codigo} cambiar={setCodigo} /></div>
      <p className="error" role="alert">{error}</p><div className="fila"><button className="boton">Recibir mis preguntas</button></div>
    </form> : <div className="mesa">
      <form className="columna" onSubmit={enviar} noValidate>
        {preguntas(codigo).map((q, i) => <section key={i} className="tarjeta pregunta"><span className="etiqueta">{TIPOS[i]}</span><h2 id={`q${i}`}>{q}</h2>
          {ev ? <><p className="dicho">{resp[i]}</p><p><b className={`nivel ${ev.notas[i].nivel}`}>{NIVEL[ev.notas[i].nivel]}</b>{ev.notas[i].texto}</p></> : <textarea aria-labelledby={`q${i}`} rows={3} maxLength={1500} value={resp[i]} placeholder="Explícalo con tus palabras" onChange={(e) => setResp(resp.map((r, k) => k === i ? e.target.value : r))} />}</section>)}
        <p className="error" role="alert">{error}</p>
        <div className="fila">{ev ? <><button type="button" className="boton" onClick={() => ir(ev.estado === "listo" ? 0 : 1)}>{ev.estado === "listo" ? "Defender otro código" : "Volver a responder"}</button><a className="enlace" href="#/tutor">Ir al tutor</a></> : <><button className="boton">Enviar mis respuestas</button><button type="button" className="enlace" onClick={() => ir(0)}>Cambiar mi código</button></>}</div>
      </form>
      <aside className="tarjeta fijo"><h2>{nombre}</h2><pre aria-label="Tu código" tabIndex={0}><code>{codigo}</code></pre><small>Tu código solo se lee, nunca se ejecuta.</small></aside>
    </div>}
  </div>;
}
