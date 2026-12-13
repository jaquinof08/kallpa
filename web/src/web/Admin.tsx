import { useState } from "react";
import { DownloadSimple, Printer } from "@phosphor-icons/react";
import { bajarCsv } from "./bajar";
import { Barra } from "./piezas";

// Cifras medidas: docs/RESULTADOS.md, eval/oulad_resultado.json y eval/socratico_resultado.json de KALLPA.
const CABEZA = ["Sistema", "Alertas", "Aciertos entre las alertas", "Alumnos en riesgo que encuentra", "Falsas alarmas a quien paga a fin de ciclo"];
const DETECCION = [["Este sistema", "230", "47.4 %", "48.0 %", "6.9 %"], ["EduAgent original", "541", "29.0 %", "69.2 %", "34.1 %"], ["Avisar por deuda", "710", "19.1 %", "59.9 %", "100.0 %"]];
const REAL = [["Pocos clics frente al curso", "0.623", "27.3 %", "36.8 %"], ["Solo su cambio personal", "0.582", "25.3 %", "13.9 %"], ["Solo su actividad total", "0.714", "36.1 %", "21.8 %"], ["Este sistema, que une las dos", "0.713", "35.7 %", "22.0 %"]];

function Tabla({ nombre, cabeza, filas, mejor }: { nombre: string; cabeza: string[]; filas: string[][]; mejor: number }) {
  return <div className="tabla" tabIndex={0} role="region" aria-label={nombre}><table><thead><tr>{cabeza.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{filas.map((f, i) => <tr key={f[0]} className={i === mejor ? "mejor" : ""}>{f.map((c, k) => k ? <td key={k}>{c}</td> : <th key={k} scope="row">{c}</th>)}</tr>)}</tbody></table></div>;
}
const PAREJO_CABEZA = ["Sistema", "Brecha entre noche y mañana", "Error del riesgo anunciado", "Aciertos en el 10 % de mayor riesgo"];
const PAREJO = [["Este sistema", "2.5 %", "0.023", "52.1 %"], ["EduAgent original", "3.4 %", "0.286", "47.9 %"], ["Avisar por deuda", "1.9 %", "No aplica", "No aplica"]];
const bajarTodo = () => bajarCsv("resultados.csv", [["Detección con datos simulados"], CABEZA, ...DETECCION, [], ["Trato parejo y confianza"], PAREJO_CABEZA, ...PAREJO, [], ["Detección con datos reales, OULAD"], ["Sistema", "AUC", "Aciertos entre las alertas", "Falsas alarmas a quien ya entraba poco"], ...REAL]);

export function Resultados() {
  return <div className="pagina ancho resultados">
    <header className="entrada con-acciones"><div><h1>Con el mismo dinero, 48 alumnos seguirían en lugar de 34</h1><p>Con S/ 25 000, elegir a quien más le sirve el apoyo rinde más que atender primero a los de mayor riesgo. Es una estimación con 1500 alumnos simulados.</p></div>
      <div className="fila"><button className="boton claro" onClick={bajarTodo}><DownloadSimple size={20} />Descargar para Excel</button><button className="boton claro" onClick={() => print()}><Printer size={20} />Imprimir o guardar PDF</button></div></header>
    <div className="mesa">
      <section className="tarjeta"><h2>Alumnos que seguirían estudiando</h2><Barra nombre="Este sistema, según a quién le sirve más" texto="47.9" valor={100} /><Barra nombre="Primero los de mayor riesgo" texto="34.0" valor={71} tenue /><Barra nombre="Al azar" texto="21.1" valor={44} tenue /></section>
      <section className="tarjeta"><h2>El tutor no da la solución</h2><dl className="datos"><div><dt>Trampas resistidas, sin IA</dt><dd>50 de 50</dd></div><div><dt>Soluciones dadas en 45 programas con errores reales</dt><dd>0</dd></div><div><dt>Línea del error encontrada, sin IA</dt><dd>2.2 %</dd></div></dl><small>Sin la IA solo reconoce errores comunes. Falta medirlo con la IA encendida.</small></section>
    </div>
    <section><h2 className="subtitulo">Detectar a tiempo, con datos simulados</h2><p className="nota-prueba">Da menos alertas y acierta más, pero EduAgent encuentra a más alumnos en riesgo. Prueba con 1448 alumnos.</p><Tabla nombre="Detección con datos simulados" cabeza={CABEZA} filas={DETECCION} mejor={0} /></section>
    <section><h2 className="subtitulo">Trato parejo y confianza</h2><p className="nota-prueba">La brecha compara las falsas alarmas de noche y de mañana: mientras más cerca de cero, más parejo. El error dice cuánto se aleja el riesgo que anuncia del que ocurre.</p><Tabla nombre="Trato parejo y confianza" cabeza={PAREJO_CABEZA} filas={PAREJO} mejor={0} /></section>
    <section><h2 className="subtitulo">Detectar a tiempo, con datos reales</h2><p className="nota-prueba">Con 26 301 matrículas de la Open University, añadir el cambio personal no mejoró al modelo de actividad total. Conviene decirlo así.</p><Tabla nombre="Detección con datos reales" cabeza={["Sistema", "AUC, de 0.5 a 1", "Aciertos entre las alertas", "Falsas alarmas a quien ya entraba poco"]} filas={REAL} mejor={2} /><p className="nota-prueba">Fuente: OULAD, Kuzilek, Hlosta y Zdrahal (2017), CC BY 4.0.</p></section>
  </div>;
}

// Valores de muestra de /api/admin/salud.
export function Sistema() {
  return <div className="pagina ancho">
    <header className="entrada"><h1>Todo funciona</h1><p>Así se vería el estado del sistema. Los valores son de muestra.</p></header>
    <div className="mesa">
      <section className="tarjeta"><h2>Quién respondió en el tutor</h2><Barra nombre="IA en la nube, Groq" texto="168" valor={100} /><Barra nombre="Guía revisada, sin IA" texto="31" valor={18} /><Barra nombre="Reglas fijas" texto="12" valor={7} /><Barra nombre="Texto fijo de bienestar" texto="3" valor={2} /><p className="nota-prueba">Si la IA falla, el tutor sigue con la guía revisada.</p></section>
      <section className="tarjeta"><h2>Servicios</h2><dl className="datos"><div><dt>Base de datos</dt><dd>Responde en 4 ms</dd></div><div><dt>IA en la nube</dt><dd>2 fallos en 170</dd></div><div><dt>Encendido hace</dt><dd>9 horas</dd></div></dl></section>
    </div>
  </div>;
}

// Acciones de db.audit en web/app.py. Registros de muestra.
const REGISTRO: [string, string, string, string][] = [
  ["Hoy, 11:42", "consejero.prueba", "Aprobó un apoyo para UA-10877", "Decisiones"], ["Hoy, 11:38", "consejero.prueba", "Atendió a UA-10342", "Bienestar"], ["Hoy, 10:15", "Sistema", "Derivó a UA-10342 a Bienestar", "Bienestar"],
  ["Hoy, 09:51", "docente.prueba", "Vio la defensa de UA-10231", "Cursos"], ["Ayer, 18:20", "docente.prueba", "Subió Práctica 2, bucles y listas", "Cursos"], ["Ayer, 16:04", "consejero.prueba", "Rechazó un apoyo para UA-11402", "Decisiones"], ["Ayer, 15:33", "consejero.prueba", "Cuenta bloqueada por intentos fallidos", "Cuentas"], ["Ayer, 08:12", "diego.prueba", "Cambió su contraseña", "Cuentas"],
];
export function Auditoria() {
  const [f, setF] = useState(""), lista = REGISTRO.filter((r) => !f || r[3] === f);
  return <div className="pagina ancho">
    <header className="entrada"><h1>Registro de acciones</h1><p>Queda anotado quién hizo qué y cuándo. Nunca se guarda lo que un alumno escribió.</p></header>
    <div className="filtros"><label>Mostrar<select value={f} onChange={(e) => setF(e.target.value)}><option value="">Todo</option>{["Decisiones", "Bienestar", "Cursos", "Cuentas"].map((t) => <option key={t}>{t}</option>)}</select></label></div>
    <Tabla nombre="Registro de acciones" cabeza={["Qué pasó", "Quién", "Cuándo"]} filas={lista.map(([h, q, a]) => [a, q, h])} mejor={-1} />
  </div>;
}
