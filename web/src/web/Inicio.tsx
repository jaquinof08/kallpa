import { useEffect, useRef, useState } from "react";
import { useInView, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { ArrowRight, CaretLeft, CaretRight, ChatsCircle, HandHeart, MagnifyingGlass, X } from "@phosphor-icons/react";
import { ListaApoyos } from "./Apoyos";
import { Foto } from "./Foto";
import { Aparece, Barra } from "./piezas";
import { BuscaBeca, Cambios, Pruebas, Roles } from "./Secciones";

const CHARLA: [string, string][] = [["Alumno", "Suma los pares de 2, 3 y 4. Me sale 4."], ["Tutor", "¿Qué entra y qué debería salir?"], ["Alumno", "Debería salir 6."], ["Tutor", "Mira total = 0, dentro del for. ¿Qué le pasa en cada vuelta?"], ["Alumno", "Dame la solución."], ["Tutor", "Esa la escribes tú. Prueba con papel, vuelta por vuelta."]];
const PASOS = [["Nota el cambio", "Mira asistencia, notas y entregas, semana a semana.", MagnifyingGlass], ["Pregunta primero", "Antes de avisar a nadie, le pregunta al alumno cómo va.", ChatsCircle], ["Una persona decide", "El presupuesto va primero donde más ayuda, y un consejero aprueba cada apoyo.", HandHeart]] as const;
const FRASE = ["La máquina avisa.", "Decide una persona."];
const DUDAS = [
  ["¿El tutor me hace la tarea?", "No. Te pregunta, te da pistas con el material de tu curso y te muestra un ejemplo parecido. La solución la escribes tú."],
  ["Si debo una cuota, ¿me marcan como alumno en riesgo?", "No. Una deuda por sí sola nunca genera un aviso. Si siempre pagas a fin de ciclo, el sistema lo toma como tu costumbre."],
  ["¿Quién ve mis datos?", "Tu caso lo ve el consejero. Tu docente solo ve qué temas cuestan más en el grupo. Antes de consultar a la IA se tapan DNI, correos y celulares, y tu nombre cuando te presentas. No escribas otros datos personales en el chat."],
  ["¿Una IA decide si recibo ayuda?", "No. El sistema propone y un consejero aprueba o rechaza cada apoyo."],
  ["¿Y si me siento muy mal?", "La IA se detiene y te da la Línea 113, opción 5. Es gratis y atiende las 24 horas."],
  ["¿Los resultados son de alumnos reales?", "Casi todos salen de alumnos simulados. También se probó con datos reales del Reino Unido y Portugal, pero ninguno es de la Autónoma. Las personas de esta página no existen."],
];
const SENALES = ["Asistencia", "Notas", "Entregas"];
const SALIDAS = [["Tutor", "#/tutor"], ["Apoyos", "#/apoyos"], ["Asistente", "#/asistente"]];
const YS = [11, 50, 89];
const GALERIA: { foto: string; pos: [number, number]; alt: string; pie: string }[] = [
  { foto: "campus", pos: [0.5, 0.12], alt: "Campus de la Universidad Autónoma del Perú", pie: "Campus Lima Sur, en Villa El Salvador" },
  { foto: "laptops", pos: [0.5, 0.4], alt: "Tres estudiantes con sus laptops", pie: "Programar en grupo, sin que nadie te sople" },
  { foto: "grupo", pos: [0.5, 0.85], alt: "Cinco amigos sonriendo", pie: "Encontrar con quién llevar el ciclo" },
  { foto: "graduado", pos: [0.5, 0.3], alt: "Un joven con toga y birrete", pie: "Llegar al final de la carrera" },
];

function Mapa() {
  const lineas = (izq: boolean) => <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{YS.map((y, i) => { const d = izq ? `M0 ${y} L100 50` : `M0 50 L100 ${y}`; return <g key={y}><path d={d} /><path className="pulso" pathLength={100} style={{ animationDelay: `${(izq ? 0 : 1.6) + i * 0.7}s` }} d={d} /></g>; })}</svg>;
  return <div className="mapa">
    <ul aria-label="Señales que revisa">{SENALES.map((s) => <li key={s}><span>{s}</span></li>)}</ul>
    {lineas(true)}<div className="nucleo" role="img" aria-label="Universidad Autónoma">A</div>{lineas(false)}
    <ul aria-label="Ayudas que ofrece">{SALIDAS.map(([s, h]) => <li key={s}><a href={h}>{s}</a></li>)}</ul>
  </div>;
}

function Galeria() {
  const ref = useRef<HTMLDialogElement>(null), [i, setI] = useState(0), mover = (n: number) => setI((x) => (x + n + GALERIA.length) % GALERIA.length), g = GALERIA[i];
  return <Aparece className="galeria ancho">
    <h2>La vida en el campus no se abandona de un día para otro</h2>
    <p>Antes de irse, un alumno falta más, entrega menos y deja de entrar al aula virtual. Ahí es cuando sirve preguntarle.</p>
    <ul>{GALERIA.map((x, k) => <li key={x.foto}><button onClick={() => { setI(k); ref.current?.showModal(); }}><Foto foto={x.foto} pos={x.pos} alt={x.alt} /><span>{x.pie}</span></button></li>)}</ul>
    <dialog ref={ref} aria-label="Fotos" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} onKeyDown={(e) => { if (e.key === "ArrowRight") mover(1); if (e.key === "ArrowLeft") mover(-1); }}>
      <div><img src={`${import.meta.env.BASE_URL}img/${g.foto}.webp`} alt={g.alt} /><p aria-live="polite">{g.pie}</p>
        <button className="redondo cerrar" aria-label="Cerrar" onClick={() => ref.current?.close()}><X size={20} /></button><button className="redondo antes" aria-label="Foto anterior" onClick={() => mover(-1)}><CaretLeft size={20} /></button><button className="redondo luego" aria-label="Foto siguiente" onClick={() => mover(1)}><CaretRight size={20} /></button></div>
    </dialog>
  </Aparece>;
}

function Charla() {
  const ref = useRef<HTMLDivElement>(null), ver = useInView(ref, { once: true, amount: 0.4 }), quieto = useReducedMotion(), [n, setN] = useState(0);
  useEffect(() => { if (!ver || n >= CHARLA.length) return; const t = setTimeout(() => setN(n + 1), n ? 900 : 200); return () => clearTimeout(t); }, [ver, n]);
  return <div className="charla" ref={ref}>{CHARLA.map(([q, t], i) => <p key={t} className={q.toLowerCase()} style={{ opacity: quieto || i < n ? 1 : 0 }}><b className="oculto">{q}: </b>{t}</p>)}</div>;
}

function Frase() {
  const ref = useRef<HTMLElement>(null), quieto = useReducedMotion(), [n, setN] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.75", "end 0.8"] });
  const total = FRASE.join(" ").split(" ").length;
  useMotionValueEvent(scrollYProgress, "change", (p) => setN((x) => Math.max(x, Math.ceil(p * (total + 1)))));
  let i = 0;
  return <section className="frase" ref={ref}><p className="ancho">{FRASE.map((f) => <span key={f}>{f.split(" ").map((w) => <span key={w} className={quieto || i++ < n ? "si" : ""}>{w} </span>)}</span>)}</p></section>;
}

export function Inicio() {
  return <>
    <section className="portada"><div className="ancho">
      <div><h1>Encuentra tu fuerza para terminar la carrera</h1>
        <p>Este sistema nota a tiempo cuando un alumno necesita ayuda, le propone un apoyo y lo acompaña a programar.</p>
        <a className="boton" href="#/ingresar">Ingresar<ArrowRight size={20} /></a>
        <small>Hay cuentas de demostración para alumno, consejero y docente.</small></div>
      <Mapa />
    </div></section>
    <Roles />
    <Galeria />
    <Aparece className="costumbre ancho">
      <div><h2>Te compara contigo, no con los demás</h2><p>Faltar dos días no significa lo mismo para todos. El sistema mira cuál es tu costumbre y avisa cuando algo cambia en ti.</p>
        <div className="dato"><b>6.9 %</b><p>de falsas alarmas entre quienes pagan a fin de ciclo. EduAgent, el sistema anterior del curso, daba 34.1&nbsp;%.<small>Datos simulados, 1448 alumnos</small></p></div></div>
      <div className="tarjeta"><h3>Asistencia de un alumno de muestra</h3><Barra nombre="Su costumbre" texto="91 %" valor={91} /><Barra nombre="Esta semana" texto="64 %" valor={64} hoy /><p>Bajó 27 puntos frente a lo que él mismo suele hacer. Por eso se le pregunta cómo va.</p></div>
    </Aparece>
    <Frase />
    <Aparece className="pasos ancho"><div className="retrato"><Foto foto="cafeteria" pos={[0.5, 0.5]} alt="Estudiantes reunidos en una mesa, vistos desde arriba" /></div>
      <div><h2>Cómo funciona</h2><ol>{PASOS.map(([t, d, Icono]) => <li key={t}><span><Icono size={24} /></span><div><h3>{t}</h3><p>{d}</p></div></li>)}</ol></div>
    </Aparece>
    <Aparece className="vitrina"><div className="ancho"><h2>Apoyos que puedes pedir</h2><ListaApoyos /></div></Aparece>
    <BuscaBeca />
    <Aparece className="tutoria ancho">
      <div><h2>Un tutor que no te sopla</h2><p>Te lleva por cinco pasos: diagnóstico, diseño, pregunta guía, pista y un ejemplo parecido. Antes de entregar, <a className="enlace" href="#/defensa">defiendes tu código</a> con tus palabras.</p>
        <div className="dato"><b>50 de 50</b><p>veces que le pidieron la solución, no la dio.<small>Prueba en el modo sin IA</small></p></div></div>
      <Charla />
    </Aparece>
    <Pruebas />
    <Aparece className="compromisos ancho"><h2>Lo que puedes exigirle</h2><div><ul><li>Que una persona decida cada apoyo.</li><li>Que tape tu nombre y tu DNI antes de consultar a una IA.</li><li>Que cada respuesta diga si la escribió una IA.</li><li>Que nunca sirva para sancionarte, cobrarte o ponerte nota.</li></ul><p><a className="enlace" href="#/privacidad">Qué hace con tus datos</a><a className="enlace" href="#/evidencia">En qué estudios se basa</a></p></div></Aparece>
    <Cambios />
    <Aparece className="dudas ancho"><h2>Preguntas frecuentes</h2><div>{DUDAS.map(([p, r]) => <details key={p} name="dudas"><summary>{p}</summary><p>{r}</p></details>)}</div></Aparece>
    <aside className="ancho"><div className="franja linea113"><p><b>¿Necesitas hablar con alguien?</b> La Línea 113 es gratis y atiende las 24 horas. Marca la opción 5.</p><a className="boton claro" href="tel:113">Llamar al 113</a></div></aside>
    <section className="cierre"><div className="ancho"><h2>Empieza por el ejercicio que no te sale</h2><p>Trae tu código aunque esté incompleto.</p><a className="boton blanco" href="#/tutor">Abrir el tutor<ArrowRight size={20} /></a></div></section>
  </>;
}
