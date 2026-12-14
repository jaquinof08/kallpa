import { useRef, useState, type FormEvent } from "react";
import { FileText, UploadSimple } from "@phosphor-icons/react";
import { api, usePide } from "./api";
import { ElegirCurso, useCurso } from "./Cursos";
import { NIVEL, type Nivel } from "./estado";
import { Barra, cuando, Espera, Texto } from "./piezas";

type Materiales = { base: boolean; materiales: { id: number; titulo: string; caracteres: number; subido_por: string; creado: string }[] };
type Defendido = { id: number; estudiante_id: string; ejercicio: string; nivel: Nivel; creado: string };
type Detalle = { codigo: string; preguntas: string[]; respuestas: string[]; evaluacion: { nivel: Nivel; comentario: string }[] };

const enBase64 = (f: File) => new Promise<string>((si, no) => { const r = new FileReader(); r.onload = () => si(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(new Error("No se pudo leer el archivo. Vuelve a elegirlo.")); r.readAsDataURL(f); });

/** El código y las respuestas se piden recién al abrirla: cada vista queda en el registro. */
function UnaDefensa({ d }: { d: Defendido }) {
  const [abierta, setAbierta] = useState(false), { datos, error, cargar } = usePide<Detalle>(abierta ? `/api/docente/defensas/${d.id}` : null);
  return <li><details onToggle={(e) => { if (e.currentTarget.open) setAbierta(true); }}><summary><span><b>{d.ejercicio}</b><small>{d.estudiante_id}, {cuando(d.creado)}</small></span><i className={`nivel ${d.nivel}`}>{NIVEL[d.nivel]}</i></summary>
    {!datos ? <Espera error={error} reintentar={cargar} /> : <><pre tabIndex={0} aria-label={`Código de ${d.estudiante_id}`}><code>{datos.codigo}</code></pre>{datos.preguntas.map((q, i) => <div key={i} className="qa"><div className="enunciado"><Texto>{q}</Texto></div><p>{datos.respuestas[i]}</p><i className={`nivel ${datos.evaluacion[i].nivel}`}>{NIVEL[datos.evaluacion[i].nivel]}</i></div>)}</>}</details></li>;
}

export function Curso() {
  const { lista, actual, espera } = useCurso();
  if (!actual || !lista) return <div className="pagina ancho"><header className="entrada"><h1>Mi curso</h1></header>{espera}</div>;
  return <div className="pagina ancho">
    <header className="entrada con-acciones"><div><h1>{actual.nombre}</h1><p>El tutor responde solo con lo que subes aquí y con la guía del curso.</p></div><ElegirCurso lista={lista} id={actual.id} /></header>
    <Contenido key={actual.id} curso={actual.id} />
  </div>;
}

function Contenido({ curso }: { curso: string }) {
  const mat = usePide<Materiales>(`/api/docente/materiales?curso_id=${curso}`), def = usePide<Defendido[]>(`/api/docente/defensas?curso_id=${curso}`);
  const [titulo, setTitulo] = useState(""), [archivo, setArchivo] = useState<File | null>(null), [error, setError] = useState(""), [aviso, setAviso] = useState(""), [quita, setQuita] = useState(0), [ocupado, setOcupado] = useState(false), entrada = useRef<HTMLInputElement>(null);
  const hacer = async (f: () => Promise<string>) => { setOcupado(true); setError(""); setAviso(""); try { setAviso(await f()); await mat.cargar(); } catch (x) { setError((x as Error).message); } setOcupado(false); };
  const subir = (e: FormEvent) => {
    e.preventDefault(); setAviso("");
    if (!archivo || titulo.trim().length < 3) return setError("Elige un archivo y ponle un título.");
    const pdf = /\.pdf$/i.test(archivo.name);
    if (!pdf && !/\.(md|txt)$/i.test(archivo.name)) return setError("Solo se aceptan archivos PDF, .md o .txt.");
    if (archivo.size > (pdf ? 10 * 1024 * 1024 : 200_000)) return setError(pdf ? "El PDF pesa más de 10 MB." : "El archivo pesa más de 200 KB.");
    hacer(async () => {
      const r = pdf ? await api<{ paginas?: number; secciones: number; recortado?: boolean }>("/api/docente/materiales/pdf", { curso_id: curso, titulo: titulo.trim(), pdf_base64: await enBase64(archivo) })
        : await api<{ paginas?: number; secciones: number; recortado?: boolean }>("/api/docente/materiales", { curso_id: curso, titulo: titulo.trim(), contenido: await archivo.text() });
      setTitulo(""); setArchivo(null); if (entrada.current) entrada.current.value = "";
      return `Subido. ${r.paginas ? `Se leyeron ${r.paginas} páginas.` : r.secciones === 1 ? "Tiene una sección." : `Quedó dividido en ${r.secciones} secciones.`}${r.recortado ? " Era muy largo y se guardó solo la primera parte." : ""} El tutor ya puede usarlo.`;
    });
  };
  const quitar = (id: number, nombre: string) => { if (quita !== id) return setQuita(id); hacer(async () => { await api(`/api/docente/materiales/${id}/quitar`, {}); return `Quitaste ${nombre}.`; }); };
  return <div className="mesa">
    <div className="columna">
      <section className="tarjeta"><h2>Material del curso</h2>
        {!mat.datos ? <Espera error={mat.error} reintentar={mat.cargar} /> : <ul className="material">{mat.datos.base && <li><FileText size={24} /><div><b>Guía del curso</b><span>Ocho temas, de variables a errores frecuentes. Viene incluida.</span></div></li>}
          {mat.datos.materiales.map((m) => <li key={m.id}><FileText size={24} /><div><b>{m.titulo}</b><span>Subido por {m.subido_por}, {cuando(m.creado)}</span></div><button className="enlace" disabled={ocupado} onBlur={() => setQuita(0)} onClick={() => quitar(m.id, m.titulo)}>{quita === m.id ? "Sí, quitar" : "Quitar"}<span className="oculto"> {m.titulo}</span></button></li>)}
          {!mat.datos.base && !mat.datos.materiales.length && <li><div><span>Todavía no hay material. Sube el sílabo para que el tutor pueda ayudar.</span></div></li>}</ul>}</section>
      <section><h2 className="subtitulo">Cómo defendieron su código</h2><p className="nota-prueba">No es una nota. Sirve para saber a quién ayudar y con qué.</p>
        {!def.datos ? <Espera error={def.error} reintentar={def.cargar} /> : def.datos.length ? <ul className="defensas">{def.datos.map((d) => <UnaDefensa key={d.id} d={d} />)}</ul> : <p className="vacio">Aquí aparecerán cuando un alumno defienda su código.</p>}</section>
    </div>
    <aside><form className="tarjeta campos" onSubmit={subir} noValidate><h2>Subir material</h2>
      <label className="soltar"><UploadSimple size={24} /><b>{archivo?.name ?? "Elegir un archivo"}</b><span>PDF hasta 10 MB, o .md y .txt hasta 200 KB</span><input ref={entrada} className="oculto" type="file" accept=".pdf,.md,.txt" onChange={(e) => { const f = e.target.files?.[0] ?? null; setArchivo(f); setError(""); if (f && !titulo) setTitulo(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120)); }} /></label>
      <label>Título<input value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} /></label>
      <p className="error" role="alert">{error}</p><button className="boton" disabled={ocupado}>{ocupado ? "Subiendo" : "Subir material"}</button><p role="status">{aviso}</p></form></aside>
  </div>;
}

type Panel = { total: number; temas: { tema: string; consultas: number; porcentaje: number }[]; pidieron_solucion_pct: number; bloques_quitados: number; intentos_manipulacion: number; eventos_simulados: number };
export function Tablero() {
  const [ejemplos, setEjemplos] = useState(true), { datos: d, error, cargar } = usePide<Panel>(`/api/docente/tablero?incluir_ejemplos=${ejemplos}`);
  const dentro = d?.temas.filter((t) => !t.tema.startsWith("Fuera del material")) ?? [], fuera = d?.temas.find((t) => t.tema.startsWith("Fuera del material"))?.consultas ?? 0, primero = dentro[0];
  const miles = (n: number) => n.toLocaleString("es-PE");
  return <div className="pagina ancho">
    <header className="entrada"><h1>{!d ? "Mi grupo" : primero ? `Lo que más le cuesta a tu grupo: ${primero.tema.toLowerCase()}` : "Todavía no hay consultas"}</h1><p>{!d ? "" : primero ? `De ${miles(d.total)} consultas al tutor, ${miles(primero.consultas)} fueron sobre ese tema.` : "Los temas aparecerán cuando tus alumnos usen el tutor."}</p></header>
    {!d ? <Espera error={error} reintentar={cargar} /> : <div className="mesa">
      <section className="tarjeta"><h2>De qué preguntan</h2>{dentro.length ? dentro.map((t, i) => <Barra key={t.tema} nombre={t.tema} texto={`${Math.round(t.porcentaje)} %`} valor={t.consultas / primero.consultas * 100} hoy={i === 0} />) : <p className="suelto">Sin consultas todavía.</p>}
        {d.eventos_simulados > 0 && <label className="casilla"><input type="checkbox" checked={ejemplos} onChange={(e) => setEjemplos(e.target.checked)} />Incluir las {miles(d.eventos_simulados)} consultas de ejemplo</label>}</section>
      <aside className="columna"><section className="tarjeta"><h2>Cómo usan el tutor</h2><dl className="datos"><div><dt>Pidieron la solución completa</dt><dd>{Math.round(d.pidieron_solucion_pct)} %</dd></div><div><dt>Veces que se quitó código de una respuesta</dt><dd>{miles(d.bloques_quitados)}</dd></div><div><dt>Intentos de saltarse las reglas</dt><dd>{miles(d.intentos_manipulacion)}</dd></div><div><dt>Preguntas fuera del material</dt><dd>{miles(fuera)}</dd></div></dl></section>
        <p className="nota-prueba">Si muchas preguntas quedan fuera del material, quizá falta subir un tema.</p><p className="nota-prueba">Aquí no ves quién preguntó ni lo que escribió, solo los totales del grupo.</p></aside>
    </div>}
  </div>;
}
