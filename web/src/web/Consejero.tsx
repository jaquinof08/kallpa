import { useState } from "react";
import { checkin, decisiones, YO, type Estado } from "./estado";
import { Pestanas } from "./Pestanas";
import { Barra } from "./piezas";

// Casos de muestra. Motivos: detect/features.py. Costos y referencias: support/catalog.py. Becas: chat/becas.py.
const PRESUPUESTO = 25000;
type Apoyo = "Mentoría" | "Microayuda" | "Recordatorio" | "Bienvenida";
const PORQUE: Record<Apoyo, string> = {
  Mentoría: "Metas semanales y manejo del tiempo con un tutor. Se apoya en InsideTrack, un estudio de Stanford.",
  Microayuda: "Cubre una deuda pequeña de alguien que va bien. Se apoya en Panther Retention Grants, de Georgia State University.",
  Recordatorio: "Avisa solo del trámite que le falta. Se apoya en el chatbot Pounce, de Georgia State University.",
  Bienvenida: "Historias de alumnos mayores que también dudaron de si encajaban. Se apoya en un estudio de Stanford sobre pertenencia.",
};
// riesgo: probabilidad de muestra de no matricularse el próximo ciclo, sin apoyo y con apoyo.
type Caso = { id: string; alumno: string; apoyo: Apoyo; costo: number; riesgo: [number, number]; motivos: string[]; medida?: [string, number, number]; nota?: string; pidio?: string; becas?: string };
export const CASOS: Caso[] = [
  { id: "UA-10231", alumno: "Ingeniería de Sistemas, sexto ciclo", apoyo: "Mentoría", costo: 120, riesgo: [34, 21], pidio: "Marcó que le vendría bien ayuda", medida: ["Asistencia", 91, 64], motivos: ["También entrega menos trabajos que de costumbre."], nota: "Debe una cuota, pero siempre paga a fin de ciclo. No cuenta como riesgo." },
  { id: "UA-10877", alumno: "Administración, octavo ciclo", apoyo: "Microayuda", costo: 450, riesgo: [41, 18], motivos: ["Tiene S/ 450 del ciclo anterior que le bloquearía la matrícula, aunque su rendimiento es bueno."], becas: "Beca Socioeconómica, fraccionamiento y Crédito Educativo" },
  { id: "UA-11402", alumno: "Psicología, cuarto ciclo", apoyo: "Mentoría", costo: 120, riesgo: [29, 19], medida: ["Entregas", 88, 52], motivos: ["Sus notas bajaron. Tiene dos cursos en riesgo."] },
  { id: "UA-10519", alumno: "Derecho, primer ciclo", apoyo: "Bienvenida", costo: 5, riesgo: [23, 17], motivos: ["Entra al aula virtual mucho menos que al inicio."], nota: "Es su primer ciclo. Se compara con el promedio de su carrera y turno." },
  { id: "UA-11038", alumno: "Contabilidad, quinto ciclo", apoyo: "Recordatorio", costo: 1, riesgo: [12, 9], motivos: ["Le falta hacer la prematrícula. Cierra el viernes de la semana 12."] },
  { id: "UA-10964", alumno: "Enfermería, tercer ciclo", apoyo: "Recordatorio", costo: 1, riesgo: [11, 8], motivos: ["Le falta hacer la prematrícula. Cierra el viernes de la semana 12."] },
];
const HABLAR = [{ id: "UA-10342", motivo: "Mensaje con señales de crisis en el chat. Contactar hoy.", crisis: true }, { id: "UA-11290", motivo: "Pidió hablar con alguien." }, { id: "UA-10688", motivo: "Dijo que piensa dejar la carrera por los pagos." }];
const APOYOS = ["Mentoría", "Microayuda", "Bienvenida", "Recordatorio"] as const;
const DIJO = { "": "", bien: "Dice que va bien", ayuda: "Marcó que le vendría bien ayuda", hablar: "Quiere hablar con alguien" };
const soles = (n: number) => `S/ ${String(n).replace(/\B(?=(\d{3})+$)/g, " ")}`;

export function Consejero() {
  const estados = decisiones.usar(), dijo = checkin.usar(), [v, setV] = useState<Estado>("propuesto"), [filtro, setFiltro] = useState<Apoyo | "">(""), [notas, setNotas] = useState<Record<string, string>>({});
  const [atendidos, setAtendidos] = useState<string[]>([]), [ultimos, setUltimos] = useState<string[]>([]), [seguro, setSeguro] = useState(false);
  const de = (c: Caso) => estados[c.id] ?? "propuesto", cuantos = (e: Estado) => CASOS.filter((c) => de(c) === e).length;
  const decidir = (ids: string[], e: Estado) => { decisiones.poner({ ...decisiones.leer(), ...Object.fromEntries(ids.map((i) => [i, e])) }); setUltimos(e === "propuesto" ? [] : ids); setSeguro(false); };
  const suma = (f: (c: Caso) => boolean) => CASOS.filter(f).reduce((s, c) => s + c.costo, 0);
  const porApoyo = APOYOS.map((a) => [a, suma((c) => c.apoyo === a && de(c) !== "rechazado")] as const);
  const tope = Math.max(...porApoyo.map(([, n]) => n), 1), espera = [...HABLAR, ...(dijo === "hablar" ? [{ id: YO, motivo: "Pidió hablar con alguien en la pregunta de la semana.", crisis: false }] : [])].filter((h) => !atendidos.includes(h.id)), faltan = cuantos("propuesto");
  const lista = CASOS.filter((c) => de(c) === v && (!filtro || c.apoyo === filtro)), reciente = CASOS.find((c) => c.id === ultimos[0]);
  const avisos = CASOS.filter((c) => c.apoyo === "Recordatorio" && de(c) === "propuesto").map((c) => c.id);
  return <div className="pagina consejero ancho">
    <header className="entrada"><h1>{faltan === 0 ? "Ya revisaste todos los casos" : faltan === 1 ? "Queda un caso por revisar" : `Tienes ${faltan} casos por revisar`}</h1><p>El sistema propone y tú decides. Primero van quienes pidieron ayuda. Los alumnos de esta prueba no existen.</p></header>
    <div className="mesa">
      <section aria-label="Casos">
        <Pestanas nombre="Estado de los casos" opciones={[["propuesto", "Por revisar", faltan], ["aprobado", "Aprobados", cuantos("aprobado")], ["rechazado", "Rechazados", cuantos("rechazado")]] as const} valor={v} cambiar={setV}>
          <div className="filtros"><label>Apoyo<select value={filtro} onChange={(e) => setFiltro(e.target.value as Apoyo | "")}><option value="">Todos</option>{APOYOS.map((a) => <option key={a}>{a}</option>)}</select></label>
            {v === "propuesto" && avisos.length > 1 && <button className="boton claro" onClick={() => seguro ? decidir(avisos, "aprobado") : setSeguro(true)} onBlur={() => setSeguro(false)}>{seguro ? `Sí, aprobar ${avisos.length}` : `Aprobar los ${avisos.length} recordatorios`}</button>}</div>
          <div className="aviso" role="status">{reciente && <><span>{de(reciente) === "aprobado" ? "Aprobaste" : "Rechazaste"}: {ultimos.length > 1 ? `${ultimos.length} recordatorios` : `${reciente.apoyo}, ${reciente.id}`}.</span><button className="enlace" onClick={() => decidir(ultimos, "propuesto")}>Deshacer</button></>}</div>
          {lista.length ? <ul className="casos">{lista.map((c) => <li key={c.id}>
            <div><h2>{c.alumno}</h2><small>{c.id}</small>{c.pidio && <p className="pidio">{c.id === YO && DIJO[dijo] || c.pidio}</p>}
              {c.medida && <div className="medidas"><p>{c.medida[0]}</p><Barra nombre="Su costumbre" texto={`${c.medida[1]} %`} valor={c.medida[1]} /><Barra nombre="Ahora" texto={`${c.medida[2]} %`} valor={c.medida[2]} hoy /></div>}
              {c.motivos.map((m) => <p key={m}>{m}</p>)}{c.nota && <p className="aclara">{c.nota}</p>}
              <details><summary>Por qué este apoyo</summary><p>{PORQUE[c.apoyo]}</p><p>Riesgo de no matricularse: {c.riesgo[0]} % sin apoyo y {c.riesgo[1]} % con apoyo. Cifras de muestra.</p>{c.becas && <p>También podría postular a: {c.becas}.</p>}</details>
              {v === "propuesto" ? <label className="apunte">Nota para el registro, opcional<input maxLength={500} value={notas[c.id] ?? ""} onChange={(e) => setNotas({ ...notas, [c.id]: e.target.value })} /></label> : notas[c.id] && <p className="aclara">Tu nota: {notas[c.id]}</p>}</div>
            <div className="propuesta"><p>Apoyo propuesto</p><b>{c.apoyo}</b><p>{soles(c.costo)}</p>
              {v === "propuesto" ? <><button className="boton" onClick={() => decidir([c.id], "aprobado")}>Aprobar<span className="oculto"> {c.apoyo} para {c.id}</span></button><button className="boton claro" onClick={() => decidir([c.id], "rechazado")}>Rechazar<span className="oculto"> {c.apoyo} para {c.id}</span></button></> : <button className="boton claro" onClick={() => decidir([c.id], "propuesto")}>Volver a revisar<span className="oculto"> {c.id}</span></button>}</div>
          </li>)}</ul> : <p className="vacio">{filtro ? "No hay casos con este apoyo." : v === "propuesto" ? "No queda nada pendiente. Los casos nuevos aparecerán aquí." : v === "aprobado" ? "Aquí verás los apoyos que apruebes." : "Aquí verás los apoyos que rechaces."}</p>}
        </Pestanas>
      </section>
      <aside className="columna">
        <section className="tarjeta hablar"><h2>Piden hablar</h2>{espera.length ? <ul>{espera.map((h) => <li key={h.id} className={h.crisis ? "urgente" : ""}><b>{h.id}</b><p>{h.motivo}</p><button className="boton claro" onClick={() => setAtendidos([...atendidos, h.id])}>Ya lo atendí<span className="oculto">: {h.id}</span></button></li>)}</ul> : <p>Nadie espera respuesta.</p>}</section>
        <section className="tarjeta caja"><h2>Presupuesto</h2><b>{soles(PRESUPUESTO - suma((c) => de(c) === "aprobado"))}</b><p>disponibles de {soles(PRESUPUESTO)}</p>
          <dl aria-label="Costo por apoyo, sin los rechazados">{porApoyo.map(([a, n]) => <div key={a}><dt>{a}</dt><dd>{soles(n)}</dd><dd aria-hidden="true"><i style={{ transform: `scaleX(${n / tope})` }} /></dd></div>)}</dl></section>
      </aside>
    </div>
  </div>;
}
