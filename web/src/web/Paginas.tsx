import { useState } from "react";
import { ArrowSquareOut, Check, X } from "@phosphor-icons/react";
import { Foto } from "./Foto";

// Historias de ejemplo: docs_uni/bienvenida.md de KALLPA. En la versión real se cambian por testimonios con permiso.
export function Bienvenida() {
  const [texto, setTexto] = useState("");
  return <div className="pagina ancho lectura">
    <header className="entrada"><h1>Casi todos dudaron al inicio</h1><p>La mayoría de alumnos de ciclos superiores cuenta que en su primer año no sabía si encajaba. Esa sensación bajó cuando hicieron amigos, conocieron a sus profesores y aprendieron a organizarse.</p></header>
    <div className="historia"><div className="retrato"><Foto foto="amarillo" pos={[0.5, 0.4]} /></div><blockquote><p>En mi primer ciclo sentía que todos sabían más que yo. Soy el primero de mi familia en la universidad. Lo que me ayudó fue ir a las asesorías y darme cuenta de que mis compañeros también tenían dudas.</p><footer>Alumno de séptimo ciclo, Ingeniería de Sistemas</footer></blockquote></div>
    <div className="historia vuelta"><div className="retrato"><Foto foto="mochila" pos={[0.5, 0.55]} /></div><blockquote><p>Trabajo de día y estudio de noche. Al inicio pensé en dejarlo. Hablé con Bienestar, me ayudaron a organizar mis horarios y me retiré de un curso a tiempo. Hoy estoy por terminar.</p><footer>Alumna de noveno ciclo, Administración</footer></blockquote></div>
    <section className="tarjeta campos"><label htmlFor="consejo"><span className="subtitulo">¿Qué le dirías a alguien que recién entra?</span></label><textarea id="consejo" rows={3} maxLength={600} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Dos o tres líneas bastan" /><small>Es solo para ti. No se guarda ni se envía.</small></section>
    <p className="nota-prueba">Las historias son de ejemplo y las fotos son de archivo. No muestran a quienes hablan.</p>
  </div>;
}

// docs/RETENCION.md de KALLPA. Cifras comprobadas en las fuentes enlazadas el 13/12/2026.
const ESTUDIOS = [
  { apoyo: "Mentoría con metas", dato: "4.3 puntos", que: "más alumnos seguían estudiando 18 meses después, frente a quienes no tuvieron mentor.", quien: "InsideTrack, más de 13 500 alumnos al azar. Bettinger y Baker, 2011", url: "https://www.nber.org/papers/w16881" },
  { apoyo: "Recordatorios", dato: "3.3 puntos", que: "más alumnos se matricularon a tiempo cuando un chatbot les recordó el trámite que les faltaba.", quien: "Pounce, Georgia State University. Page y Gehlbach, 2017", url: "https://journals.sagepub.com/doi/full/10.1177/2332858417749220" },
  { apoyo: "Bienvenida", dato: "26 911", que: "alumnos probaron una actividad de menos de 30 minutos. Más personas completaron el primer año, pero solo donde la universidad les daba ocasión de integrarse.", quien: "Walton y colegas, revista Science, 2023", url: "https://pure.psu.edu/en/publications/where-and-with-whom-does-a-brief-social-belonging-intervention-pr/" },
  { apoyo: "Combinar apoyos", dato: "40 % frente a 22 %", que: "se tituló en tres años, con y sin el programa. No hay un truco único: funciona la combinación.", quien: "CUNY ASAP, Nueva York. MDRC, 2015", url: "https://www.mdrc.org/work/publications/doubling-graduation-rates" },
];
export function Evidencia() {
  return <div className="pagina ancho lectura">
    <header className="entrada"><h1>Apoyos que ya se probaron en otras universidades</h1><p>El sistema no inventa los apoyos. Parte de lo que funcionó en otros lugares, casi siempre en Estados Unidos. Falta comprobar si funciona igual aquí.</p></header>
    <ul className="estudios">{ESTUDIOS.map((e) => <li key={e.apoyo}><h2>{e.apoyo}</h2><div><b>{e.dato}</b><p>{e.que}</p><a className="enlace" href={e.url} target="_blank" rel="noreferrer">{e.quien}<ArrowSquareOut size={16} /></a></div></li>)}</ul>
    <section className="tarjeta"><h2>Y en el Perú</h2><p>Según el Minedu, 11.5 % de los universitarios interrumpió sus estudios en el ciclo 2021-1. Es un dato nacional, no de la Universidad Autónoma. <a className="enlace" href="https://elperuano.pe/noticia/132960-tasa-de-desercion-en-educacion-universitaria-se-redujo-a-115" target="_blank" rel="noreferrer">Leer en El Peruano</a></p></section>
    <section><h2 className="subtitulo">Cómo se comprobaría en la universidad</h2><p className="suelto">Con un piloto de un ciclo. Entre los alumnos que pueden recibir un apoyo, se sortea quién lo recibe primero y se compara cuántos siguen al ciclo siguiente. Sin esa prueba, las recomendaciones son solo una hipótesis.</p></section>
  </div>;
}

// docs/FICHA_SISTEMA.md de KALLPA.
const SI = ["Avisar a un consejero cuando algo cambia en ti", "Proponer un apoyo, que una persona aprueba o rechaza", "Darte pistas para programar, con el material de tu curso"];
const NO = ["Sancionarte, cobrarte o negarte la matrícula", "Ponerte una nota", "Decidir algo sobre ti sin que lo vea una persona"];
const CUIDA: [string, string][] = [
  ["Qué datos mira", "Asistencia, entregas, notas parciales, uso del aula virtual y tu costumbre de pago. No usa tu turno, si trabajas ni si eres el primero de tu familia en la universidad."],
  ["Qué no se guarda", "Tu nombre, tu DNI y lo que escribes en los chats. En las pantallas apareces con un código."],
  ["Qué ve la IA externa", "Solo el texto de tu pregunta. Antes se tapan DNI, correos y celulares, y tu nombre cuando te presentas («me llamo…»). Si escribes tu nombre en otra parte, no podemos reconocerlo: mejor no lo pongas."],
  ["Quién ve qué", "El consejero ve tu caso. Tu docente ve cómo defendiste tu código y los temas que cuestan al grupo. Nadie lee tus conversaciones."],
  ["Cómo sabes quién te responde", "Cada respuesta dice si la escribió una IA o si es un texto revisado."],
  ["Qué puedes reclamar", "Antes de avisar a nadie, el sistema te pregunta cómo vas. Puedes pedir que una persona revise cualquier propuesta."],
];
const LIMITES = ["Las cifras salen de alumnos simulados. Muestran que el mecanismo funciona, no su efecto real.", "El detector de crisis reconoce frases y puede no entender formas indirectas. No reemplaza a Bienestar.", "Defiende tu código puede equivocarse al estimar cuánto entiendes. Por eso no es una nota."];
export function Privacidad() {
  return <div className="pagina ancho lectura">
    <header className="entrada"><h1>Qué hace con tus datos y qué no</h1><p>El reglamento peruano de inteligencia artificial pide cuidado especial en educación. Así lo aplicaría este proyecto.</p></header>
    <div className="sirve"><section><h2>Sirve para</h2><ul>{SI.map((t) => <li key={t}><Check size={20} />{t}</li>)}</ul></section><section><h2>No sirve para</h2><ul>{NO.map((t) => <li key={t}><X size={20} />{t}</li>)}</ul></section></div>
    <dl className="cuida">{CUIDA.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
    <section className="tarjeta"><h2>Lo que todavía no sabe hacer bien</h2><ul className="limites">{LIMITES.map((t) => <li key={t}>{t}</li>)}</ul></section>
    <p className="nota-prueba">Esta página es una maqueta: no pide ni envía datos tuyos. Lo que escribes se queda en tu navegador. Normas: <a className="enlace" href="https://www.gob.pe/institucion/pcm/normas-legales/7133522-115-2025-pcm" target="_blank" rel="noreferrer">Decreto Supremo 115-2025-PCM</a>, reglamento de la Ley 31814, y Ley 29733 de protección de datos.</p>
  </div>;
}
