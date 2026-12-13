import { useRef, useState, type FormEvent } from "react";
import { FileText, UploadSimple } from "@phosphor-icons/react";
import { Barra } from "./piezas";
import { defendidos, type Defendido } from "./estado";
import { NIVEL } from "./revisar";

// Reglas de /api/docente/materiales: PDF hasta 10 MB; .md y .txt hasta 200 KB. El archivo no sale del navegador.
type Material = { id: number; titulo: string; detalle: string };
const MATERIALES: Material[] = [{ id: 1, titulo: "Sílabo del curso", detalle: "Tres unidades, 16 semanas" }, { id: 2, titulo: "Práctica 2, bucles y listas", detalle: "Subido el 3 de noviembre" }];
// Defensas de muestra.
const DEFENSAS: Defendido[] = [
  { id: "UA-10231", ejercicio: "Sumar los pares", nivel: "media", codigo: "def sumar_pares(lista):\n    total = 0\n    for n in lista:\n        if n % 2 == 0:\n            total += n\n    return total", qa: [
    ["¿Por qué total empieza en 0 y qué pasaría si empezara con otro valor?", "Porque ahí voy guardando la suma. Si empieza en 5, el resultado sale con 5 de más.", "alta"],
    ["¿Qué devuelve sumar_pares si lista llega vacío?", "Creo que nada.", "baja"],
    ["¿Cuántas veces recorre tu código los datos?", "Una sola vez, por eso con más datos demora más pero parejo.", "alta"]] },
  { id: "UA-11576", ejercicio: "Contar vocales", nivel: "alta", codigo: "def contar_vocales(texto):\n    cuenta = 0\n    for letra in texto.lower():\n        if letra in \"aeiou\":\n            cuenta += 1\n    return cuenta", qa: [
    ["¿Por qué cuenta empieza en 0?", "Porque al inicio todavía no vi ninguna vocal, y sumo 1 cuando la letra está en aeiou.", "alta"],
    ["¿Qué devuelve contar_vocales si texto llega vacío?", "Devuelve 0, porque el bucle no da ninguna vuelta y cuenta se queda como empezó.", "alta"],
    ["¿Cuántas veces recorre tu código los datos?", "Una vez, letra por letra. Con un texto el doble de largo, da el doble de vueltas.", "alta"]] },
  { id: "UA-10805", ejercicio: "Promedio de notas", nivel: "baja", codigo: "def promedio(notas):\n    suma = 0\n    for n in notas:\n        suma += n\n    return suma / len(notas)", qa: [
    ["¿Por qué suma empieza en 0?", "Así estaba en el ejemplo.", "baja"],
    ["En la línea 5 divides entre la cantidad de datos. ¿Qué pasa si llegan cero datos?", "No sé.", "baja"],
    ["¿Cuántas veces recorre tu código los datos?", "Una vez porque hay un for.", "media"]] },
];

export function Curso() {
  const [mat, setMat] = useState(MATERIALES), [titulo, setTitulo] = useState(""), [archivo, setArchivo] = useState<File | null>(null), [error, setError] = useState(""), [aviso, setAviso] = useState(""), [quita, setQuita] = useState(0), entrada = useRef<HTMLInputElement>(null), recientes = defendidos.usar();
  const subir = (e: FormEvent) => {
    e.preventDefault(); setAviso("");
    if (!archivo || titulo.trim().length < 3) return setError("Elige un archivo y ponle un título.");
    const pdf = /\.pdf$/i.test(archivo.name);
    if (!pdf && !/\.(md|txt)$/i.test(archivo.name)) return setError("Solo se aceptan archivos PDF, .md o .txt.");
    if (archivo.size > (pdf ? 10 * 1024 * 1024 : 200_000)) return setError(pdf ? "El PDF pesa más de 10 MB." : "El archivo pesa más de 200 KB.");
    setMat([{ id: Date.now(), titulo: titulo.trim(), detalle: archivo.name }, ...mat]); setAviso("Agregado a la lista. En esta prueba el archivo no se sube.");
    setError(""); setTitulo(""); setArchivo(null); if (entrada.current) entrada.current.value = "";
  };
  return <div className="pagina ancho">
    <header className="entrada"><h1>Programación en Python</h1><p>El tutor responde solo con lo que subes aquí y con la guía del curso.</p></header>
    <div className="mesa">
      <div className="columna">
        <section className="tarjeta"><h2>Material del curso</h2>
          <ul className="material"><li><FileText size={24} /><div><b>Guía del curso</b><span>Ocho temas, de variables a errores frecuentes. Viene incluida.</span></div></li>
            {mat.map((m) => <li key={m.id}><FileText size={24} /><div><b>{m.titulo}</b><span>{m.detalle}</span></div><button className="enlace" onBlur={() => setQuita(0)} onClick={() => { if (quita !== m.id) return setQuita(m.id); setMat(mat.filter((x) => x.id !== m.id)); setAviso(`Quitaste ${m.titulo}.`); }}>{quita === m.id ? "Sí, quitar" : "Quitar"}<span className="oculto"> {m.titulo}</span></button></li>)}</ul></section>
        <section><h2 className="subtitulo">Cómo defendieron su código</h2><p className="nota-prueba">No es una nota. Sirve para saber a quién ayudar y con qué.</p>
          <ul className="defensas">{[...recientes, ...DEFENSAS].map((d, i) => <li key={recientes.length - i}><details><summary><span><b>{d.ejercicio}</b><small>{d.id}{d.nueva && ", recién defendido"}</small></span><i className={`nivel ${d.nivel}`}>{NIVEL[d.nivel]}</i></summary><pre tabIndex={0} aria-label={`Código de ${d.id}`}><code>{d.codigo}</code></pre>{d.qa.map(([q, a, n]) => <div key={q} className="qa"><b>{q}</b><p>{a}</p><i className={`nivel ${n}`}>{NIVEL[n]}</i></div>)}</details></li>)}</ul></section>
      </div>
      <aside><form className="tarjeta campos" onSubmit={subir} noValidate><h2>Subir material</h2>
        <label className="soltar"><UploadSimple size={24} /><b>{archivo?.name ?? "Elegir un archivo"}</b><span>PDF hasta 10 MB, o .md y .txt hasta 200 KB</span><input ref={entrada} className="oculto" type="file" accept=".pdf,.md,.txt" onChange={(e) => { setArchivo(e.target.files?.[0] ?? null); setError(""); }} /></label>
        <label>Título<input value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} /></label>
        <p className="error" role="alert">{error}</p><button className="boton">Subir material</button><p role="status">{aviso}</p></form></aside>
    </div>
  </div>;
}

// Conteos de muestra. /api/docente/tablero solo entrega datos agregados, nunca conversaciones.
const TEMAS: [string, number][] = [["Bucles", 31], ["Listas", 24], ["Funciones", 17], ["Condicionales", 11], ["Errores frecuentes", 9], ["Cadenas de texto", 5], ["Variables", 3]];
export function Tablero() {
  return <div className="pagina ancho">
    <header className="entrada"><h1>A tu grupo le cuestan los bucles</h1><p>De 214 consultas al tutor en este ciclo, 31 de cada 100 fueron sobre ese tema. Cifras de muestra.</p></header>
    <div className="mesa">
      <section className="tarjeta"><h2>De qué preguntan</h2>{TEMAS.map(([t, n], i) => <Barra key={t} nombre={t} texto={`${n} %`} valor={n / TEMAS[0][1] * 100} hoy={i === 0} />)}</section>
      <aside className="columna"><section className="tarjeta"><h2>Cómo usan el tutor</h2><dl className="datos"><div><dt>Pidieron la solución completa</dt><dd>22 %</dd></div><div><dt>Veces que el tutor la dio</dt><dd>0</dd></div><div><dt>Intentos de saltarse las reglas</dt><dd>4</dd></div><div><dt>Preguntas fuera del material</dt><dd>9</dd></div></dl></section>
        <p className="nota-prueba">Si muchas preguntas quedan fuera del material, quizá falta subir un tema.</p><p className="nota-prueba">Aquí no ves quién preguntó ni lo que escribió, solo los totales del grupo.</p></aside>
    </div>
  </div>;
}
