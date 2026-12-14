import { useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, ArrowSquareOut } from "@phosphor-icons/react";
import { Pestanas } from "./Pestanas";
import { Aparece, Barra } from "./piezas";

// Secciones de la portada: qué ve cada rol, becas, resultados medidos y novedades. Las barras son un ejemplo de cada pantalla.
type Rol = "alumno" | "consejero" | "docente" | "admin";
const ROLES: Record<Rol, { pregunta: string; texto: string; boton: string; ir: string; muestra: ReactNode }> = {
  alumno: { pregunta: "¿Cómo voy y qué hago ahora?", texto: "Tu avance, tus plazos, el tutor y los apoyos que puedes pedir.", boton: "Entrar como alumno", ir: "#/ciclo",
    muestra: <><h4>Entregas</h4><Barra nombre="Tu costumbre" texto="86 %" valor={86} tenue /><Barra nombre="Ahora" texto="57 %" valor={57} hoy /></> },
  consejero: { pregunta: "¿A quién ayudo primero?", texto: "Los casos ordenados por dónde un apoyo cambia más, con el presupuesto a la vista.", boton: "Entrar como consejero", ir: "#/consejero",
    muestra: <><h4>Microayuda de S/ 450</h4><p>Le va bien, pero una deuda le bloquearía la matrícula.</p><Barra nombre="Riesgo sin apoyo" texto="41 %" valor={41} hoy /><Barra nombre="Riesgo con apoyo" texto="18 %" valor={18} /></> },
  docente: { pregunta: "¿En qué se traba mi grupo?", texto: "Subes tu sílabo y el tutor responde con él. Ves los temas que más cuestan, nunca las conversaciones.", boton: "Entrar como docente", ir: "#/curso",
    muestra: <><h4>De qué preguntan</h4><Barra nombre="Bucles" texto="31 %" valor={100} hoy /><Barra nombre="Listas" texto="24 %" valor={77} /><Barra nombre="Funciones" texto="17 %" valor={55} /></> },
  admin: { pregunta: "¿Funciona y se puede demostrar?", texto: "Los resultados medidos, los reportes para descargar, las cuentas y el registro de cada decisión.", boton: "Entrar como administrador", ir: "#/resultados",
    muestra: <><h4>Falsas alarmas a quien paga a fin de ciclo</h4><Barra nombre="Este sistema" texto="6.9 %" valor={6.9} /><Barra nombre="EduAgent original" texto="34.1 %" valor={34.1} tenue /></> },
};

export function Roles() {
  const [rol, setRol] = useState<Rol>("alumno"), r = ROLES[rol];
  return <Aparece className="roles ancho">
    <h2>Cada persona ve lo que le toca</h2>
    <div><Pestanas nombre="Elige un rol" valor={rol} cambiar={setRol} opciones={[["alumno", "Alumno"], ["consejero", "Consejero"], ["docente", "Docente"], ["admin", "Administrador"]] as const}>
      <div className="rol" key={rol}><div><h3>{r.pregunta}</h3><p>{r.texto}</p><a className="boton" href={r.ir}>{r.boton}<ArrowRight size={20} /></a></div>
        <div className="tarjeta">{r.muestra}<small>{rol === "admin" ? "Datos simulados, 1448 alumnos" : "Ejemplo de lo que verás al entrar"}</small></div></div>
    </Pestanas></div>
  </Aparece>;
}

// Reglas: chat/becas.py. Fechas comprobadas en gob.pe/pronabec y El Peruano el 13/12/2026.
type Beca = [nombre: string, texto: string, url?: string];
const MOMENTOS: [string, string, Beca[]][] = [
  ["autonoma", "ya estudio en la Autónoma", [["Beca Socioeconómica", "Rebaja la pensión según una evaluación de Bienestar. Es un ejemplo: falta confirmar las reglas reales."], ["Beca de Excelencia Académica", "La mitad de la pensión del ciclo siguiente, con promedio de 15 o más. También es un ejemplo."], ["Crédito Educativo", "Un préstamo del Estado que luego se devuelve. Revisa si hay una convocatoria abierta.", "https://www.pronabec.gob.pe/"]]],
  ["colegio", "estoy terminando el colegio", [["Beca 18", "Paga la carrera completa a quien tiene buen rendimiento y pocos recursos. La convocatoria 2027 ofrece 6000 becas y ya cerró su inscripción.", "https://www.pronabec.gob.pe/beca-18/"], ["Beca Perú", "Vacantes que donan universidades e institutos privados. La última postulación de 2026 cerró el 8 de julio.", "https://www.gob.pe/institucion/pronabec/noticias/1415682-este-miercoles-8-de-julio-cierra-postulacion-a-beca-peru-2026-para-estudiar-una-carrera"]]],
  ["publica", "estudio en una universidad pública", [["Beca Permanencia", "Ayuda con alimentación, movilidad y útiles hasta terminar la carrera. Se convoca por campañas.", "https://www.gob.pe/institucion/pronabec/colecciones/6339-noticias-sobre-beca-permanencia"]]],
  ["egreso", "ya terminé la carrera", [["Beca Generación del Bicentenario", "Maestría o doctorado en el extranjero, para quienes egresaron en el tercio superior.", "https://www.gob.pe/institucion/pronabec/noticias/1468461-conoce-los-requisitos-para-obtener-una-beca-de-posgrado-en-el-extranjero"]]],
];

export function BuscaBeca() {
  const [m, setM] = useState("autonoma"), lista = MOMENTOS.find(([id]) => id === m)![2];
  return <Aparece className="momento ancho">
    <h2 className="oculto">Becas</h2>
    <label>Busco una beca y <select value={m} onChange={(e) => setM(e.target.value)}>{MOMENTOS.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></label>
    <ul key={m} aria-live="polite">{lista.map(([n, t, url]) => <li key={n}><h3>{n}</h3><p>{t}</p>{url && <a className="enlace" href={url} target="_blank" rel="noreferrer">Ver en Pronabec<ArrowSquareOut size={16} /></a>}</li>)}</ul>
    <p className="nota-prueba">{m === "autonoma" ? <>Con tu cuenta, el sistema revisa los requisitos por ti. <a className="enlace" href="#/apoyos">Ver las becas para mi perfil</a></> : "Las fechas cambian cada año. Confírmalas siempre en Pronabec."}</p>
  </Aparece>;
}

// docs/RESULTADOS.md, eval/oulad_resultado.json y datos/uci_697/LEEME.md. El área de cada cuadrado es proporcional.
const PRUEBAS: [number, string, string, string][] = [
  [26301, "26 301", "matrículas reales del Reino Unido", "Datos de la Open University. Aquí no le ganó a una regla simple, y por eso falta probarlo en la Autónoma."],
  [3630, "3630", "alumnos reales de Portugal", "Con solo el primer semestre encontró a 47 de cada 100 que abandonaron, y acertó en 99 de cada 100 avisos."],
  [1448, "1448", "alumnos simulados", "Con ellos se midieron las falsas alarmas: 6.9 % frente al 34.1 % del sistema anterior."],
];
export function Pruebas() {
  return <Aparece className="pruebas"><div className="ancho">
    <h2>Con quiénes se puso a prueba</h2><p>Cada cuadrado crece según cuántos casos hay en los datos.</p>
    <ul>{PRUEBAS.map(([n, t, q, d], i) => <li key={t}><i className={i === 2 ? "simulado" : ""} style={{ "--lado": Math.sqrt(n / PRUEBAS[0][0]) } as CSSProperties} aria-hidden="true" /><h3><b>{t}</b> {q}</h3><p>{d}</p></li>)}</ul>
  </div></Aparece>;
}

const CAMBIOS: [string, [string, string][]][] = [
  ["10 de diciembre", [["El alumno defiende su código antes de entregarlo", "#/defensa"]]],
  ["11 de diciembre", [["El sistema se prueba con datos de alumnos reales", "#/resultados"]]],
  ["12 de diciembre", [["El docente sube su sílabo y el tutor responde con él", "#/curso"], ["Las becas se revisan según tu perfil", "#/apoyos"], ["Los gráficos se bajan como imagen o para Excel", "#/reportes"]]],
  ["13 de diciembre", [["Lo que aprueba el consejero le llega al alumno", "#/consejero"]]],
];
export function Cambios() {
  return <Aparece className="cambios ancho"><h2>Lo último que se construyó</h2>
    <ol>{CAMBIOS.map(([dia, l]) => <li key={dia}><h3>{dia}</h3>{l.map(([t, h]) => <a key={t} href={h}>{t}</a>)}</li>)}</ol>
  </Aparece>;
}
