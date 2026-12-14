import { useRef, useState, type FormEvent } from "react";
import { api } from "./api";
import { ElegirCurso, useCurso } from "./Cursos";
import { Editor } from "./Editor";
import { codigo as guardado, NIVEL, type Nivel } from "./estado";
import { Texto } from "./piezas";

const ETAPAS = ["Tu código", "Tres preguntas", "Resultado"];
const VEREDICTO: Record<string, string> = { terminado: "Entiendes tu código", casi: "Ya casi", repasar: "Todavía no" };
type Preguntas = { id: number; preguntas: string[]; tipos_texto: string[] };
type Resultado = { evaluacion: { nivel: Nivel; comentario: string }[]; estado: string; mensaje: string };

export function Defensa() {
  const { lista, actual, espera } = useCurso(), codigo = guardado.usar();
  const [nombre, setNombre] = useState(""), [p, setP] = useState<Preguntas | null>(null), [ev, setEv] = useState<Resultado | null>(null);
  const [resp, setResp] = useState(["", "", ""]), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), titulo = useRef<HTMLHeadingElement>(null);
  const etapa = ev ? 2 : p ? 1 : 0;
  const arriba = () => { scrollTo(0, 0); titulo.current?.focus({ preventScroll: true }); };
  const hacer = async (f: () => Promise<void>) => { setOcupado(true); setError(""); try { await f(); arriba(); } catch (x) { setError((x as Error).message); } setOcupado(false); };
  const volver = () => { setP(null); setEv(null); setError(""); arriba(); };
  const empezar = () => {
    if (!actual) return;
    if (nombre.trim().length < 3 || codigo.trim().length < 10) return setError("Escribe el nombre del ejercicio y pega tu código.");
    hacer(async () => { const x = await api<Preguntas>("/api/tutor/defensa", { curso_id: actual.id, ejercicio: nombre.trim(), codigo }); setResp(["", "", ""]); setEv(null); setP(x); });
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (ev || !p) return;
    if (resp.some((r) => r.trim().length < 3)) return setError("Responde las tres preguntas.");
    hacer(async () => setEv(await api<Resultado>(`/api/tutor/defensa/${p.id}/respuestas`, { respuestas: resp })));
  };
  return <div className="pagina ancho defensa">
    <header className="entrada"><h1 ref={titulo} tabIndex={-1}>{ev ? VEREDICTO[ev.estado] : "Defiende tu código"}</h1><p>{ev ? ev.mensaje : "Antes de entregar, explica con tus palabras lo que escribiste. No es una nota: tu docente ve el resultado para saber en qué ayudarte."}</p></header>
    <ol className="etapas">{ETAPAS.map((t, i) => <li key={t} className={i < etapa ? "si" : ""} aria-current={i === etapa ? "step" : undefined}>{t}</li>)}</ol>
    {!actual || !lista ? espera : !p ? <form className="tarjeta campos" onSubmit={(e) => { e.preventDefault(); empezar(); }} noValidate>
      <ElegirCurso lista={lista} id={actual.id} />
      <label>Nombre del ejercicio<input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} placeholder="Por ejemplo, promedio de notas" /></label>
      <div><p className="rotulo">Tu código</p><Editor nombre="Tu código en Python" valor={codigo} cambiar={guardado.poner} /></div>
      <p className="error" role="alert">{error}</p><div className="fila"><button className="boton" disabled={ocupado}>{ocupado ? "Preparando las preguntas" : "Recibir mis preguntas"}</button></div>
    </form> : <div className="mesa">
      <form className="columna" onSubmit={enviar} noValidate>
        {p.preguntas.map((q, i) => <section key={i} className="tarjeta pregunta"><span className="etiqueta">{p.tipos_texto[i] ?? "Pregunta"}</span><div className="enunciado" id={`q${i}`}><Texto>{q}</Texto></div>
          {ev ? <><p className="dicho">{resp[i]}</p><div className="juicio"><b className={`nivel ${ev.evaluacion[i].nivel}`}>{NIVEL[ev.evaluacion[i].nivel]}</b><Texto>{ev.evaluacion[i].comentario}</Texto></div></> : <textarea aria-labelledby={`q${i}`} rows={3} maxLength={1500} value={resp[i]} placeholder="Explícalo con tus palabras" onChange={(e) => setResp(resp.map((r, k) => k === i ? e.target.value : r))} />}</section>)}
        <p className="error" role="alert">{error}</p>
        <div className="fila">{ev ? <><button type="button" className="boton" disabled={ocupado} onClick={ev.estado === "terminado" ? volver : empezar}>{ev.estado === "terminado" ? "Defender otro código" : "Defenderlo otra vez"}</button><a className="enlace" href="#/tutor">Ir al tutor</a></> : <><button className="boton" disabled={ocupado}>{ocupado ? "Revisando tus respuestas" : "Enviar mis respuestas"}</button><button type="button" className="enlace" onClick={volver}>Cambiar mi código</button></>}</div>
      </form>
      <aside className="tarjeta fijo"><h2>{nombre}</h2><pre aria-label="Tu código" tabIndex={0}><code>{codigo}</code></pre><small>Tu código solo se lee, nunca se ejecuta.</small></aside>
    </div>}
  </div>;
}
