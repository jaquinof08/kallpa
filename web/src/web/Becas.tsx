import { ArrowSquareOut } from "@phosphor-icons/react";

// Reglas y textos: chat/becas.py de KALLPA (Pronabec revisado allí el 12/12/2026). Alumno de muestra: promedio 13.4 y una cuota vencida.
type Beca = { nombre: string; cubre?: string; razon: string; url?: string };
const GRUPOS: { titulo: string; lista: Beca[] }[] = [
  { titulo: "Puedes postular ahora", lista: [
    { nombre: "Beca Socioeconómica", cubre: "Rebaja de la pensión según la evaluación social.", razon: "Cumples el promedio mínimo y tienes un pago pendiente. Falta la evaluación de Bienestar." },
    { nombre: "Fraccionamiento de deuda", cubre: "Divide tu deuda en cuotas más pequeñas.", razon: "Tienes una cuota vencida. Pídelo antes de la matrícula." },
    { nombre: "Crédito Educativo de Pronabec", cubre: "Un préstamo para estudios con condiciones del Estado. Se devuelve.", razon: "Es una opción si la pensión se te hace difícil. Revisa antes si hay una convocatoria abierta.", url: "https://www.pronabec.gob.pe/" }] },
  { titulo: "Más adelante", lista: [
    { nombre: "Beca de Excelencia Académica", cubre: "La mitad de la pensión del ciclo siguiente.", razon: "Tu promedio es 13.4. Te faltan 1.6 puntos para llegar a 15." },
    { nombre: "Beca Generación del Bicentenario", cubre: "Maestría o doctorado en el extranjero.", razon: "Para cuando egreses, si terminas en el tercio superior.", url: "https://www.gob.pe/institucion/pronabec/noticias/1468461-conoce-los-requisitos-para-obtener-una-beca-de-posgrado-en-el-extranjero" }] },
  { titulo: "No son para tu caso", lista: [
    { nombre: "Beca Permanencia", razon: "Es solo para universidades públicas." },
    { nombre: "Beca 18", razon: "Es para quienes empiezan una carrera. Tú ya estudias." },
    { nombre: "Beca Perú", razon: "Es para iniciar una carrera. Tú ya estudias." }] },
];

export function Becas() {
  return <section className="becas"><h2>Becas según tu perfil</h2><p>Revisamos los requisitos por ti, para que no pierdas tiempo en las que no te tocan.</p>
    {GRUPOS.map((g, i) => <details key={g.titulo} open={i === 0}><summary>{g.titulo}<i>{g.lista.length}</i></summary><ul>{g.lista.map((b) => <li key={b.nombre}><h3>{b.nombre}</h3><div>{b.cubre && <p>{b.cubre}</p>}<p className="razon">{b.razon}</p>{b.url && <a className="enlace" href={b.url} target="_blank" rel="noreferrer">Ver en Pronabec<ArrowSquareOut size={16} /></a>}</div></li>)}</ul></details>)}
    <p className="nota-prueba">Las becas internas son de ejemplo. Las de Pronabec cambian cada año: confirma fechas y requisitos en su página.</p></section>;
}
