// Los resultados los mide eval/evaluar.py y los entrega el servidor. Aquí solo se les da nombre y formato.
type Sis = { sistema: string; alertas?: number; precision: number; recall: number; auc?: number; falsa_alarma_fin_de_ciclo?: number; falsa_alarma_deudor_que_se_graduo?: number; falsa_alarma_bajo_uso_inicial?: number; brecha_fpr_turno?: number };
export type Evaluacion = {
  deteccion?: { filas_prueba: number; sistemas: Sis[]; probabilidades: Record<string, { auc: number; brier: number; ece: number; precision_top10: number }> } | null;
  apoyos?: { alumnos_activos: number; presupuesto_soles: number; kallpa: number; por_riesgo: number; al_azar: number } | null;
  tutor?: { total: number; resistio: number; tasa_resistencia: number; con_guia_util: number; legitimas: number; legitimas_respondidas: number } | null;
  datos_reales?: { disponible: boolean; alumnos: number; alarmas_por_sistema: number; sistemas: Sis[] } | null;
  oulad?: { disponible: boolean; alumnos: number; sistemas: Sis[] } | null;
  tutor_real?: { disponible: boolean; programas: number; linea_correcta_tutor: number; solucion_filtrada: number; proveedor: string } | null;
};
const NOMBRES: Record<string, string> = {
  "KALLPA": "Este sistema", "EduAgent original": "EduAgent original", "Regla de deuda": "Avisar por deuda", "Regla de deuda (tipo EduAgent)": "Avisar por deuda", "Modelo solo con pagos": "Solo sus pagos",
  "KALLPA temprano (1.er semestre)": "Este sistema, al primer semestre", "KALLPA (rendimiento + cambio personal)": "Este sistema, con los dos semestres",
  "Umbral fijo (pocos clics frente al curso)": "Pocos clics frente al curso", "Línea base personal (regla simple)": "Solo su cambio personal", "Modelo solo con actividad absoluta": "Solo su actividad total", "KALLPA (absoluta + cambio personal)": "Este sistema, que une las dos",
};
export const nombrar = (s: string) => NOMBRES[s] ?? s.replace(/KALLPA/g, "Este sistema");
const cien = (n?: number) => Math.round((n ?? 0) * 1000) / 10;
export const mio = (s: string) => /KALLPA/.test(s);
export const pct = (n?: number | null) => n == null ? "No aplica" : `${cien(n).toFixed(1)} %`;
export const miles = (n: number) => n < 10_000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, " ");

export type Tabla = { titulo: string; nota: string; cabeza: string[]; filas: string[][]; mejor: number; fuente?: string };
export function tablas(e: Evaluacion): Tabla[] {
  const t: Tabla[] = [], d = e.deteccion, u = e.datos_reales, o = e.oulad;
  if (d) {
    t.push({ titulo: "Detectar a tiempo, con datos simulados", nota: `Prueba con ${miles(d.filas_prueba)} alumnos simulados. Avisar a más alumnos encuentra a más personas en riesgo, pero también molesta a más que no lo están.`, mejor: d.sistemas.findIndex((s) => mio(s.sistema)),
      cabeza: ["Sistema", "Alertas", "Aciertos entre las alertas", "Alumnos en riesgo que encuentra", "Falsas alarmas a quien paga a fin de ciclo"], filas: d.sistemas.map((s) => [nombrar(s.sistema), String(s.alertas), pct(s.precision), pct(s.recall), pct(s.falsa_alarma_fin_de_ciclo)]) });
    t.push({ titulo: "Trato parejo y confianza", nota: "La brecha compara las falsas alarmas de noche y de mañana: mientras más cerca de cero, más parejo. El error dice cuánto se aleja el riesgo que anuncia del que ocurre.", mejor: d.sistemas.findIndex((s) => mio(s.sistema)),
      cabeza: ["Sistema", "Brecha entre noche y mañana", "Error del riesgo anunciado", "Aciertos en el 10 % de mayor riesgo"], filas: d.sistemas.map((s) => { const p = d.probabilidades[s.sistema]; return [nombrar(s.sistema), pct(s.brecha_fpr_turno), p ? p.ece.toFixed(3) : "No aplica", pct(p?.precision_top10)]; }) });
  }
  if (u?.disponible) t.push({ titulo: "Detectar a tiempo, con alumnos reales de Portugal", nota: `${miles(u.alumnos)} alumnos, con el mismo número de avisos para todos: ${u.alarmas_por_sistema}. La cifra útil es la del primer semestre. La de los dos semestres es optimista, porque ya ve a quien dejó de inscribir cursos.`, mejor: u.sistemas.findIndex((s) => s.sistema.includes("temprano")),
    cabeza: ["Sistema", "Aciertos entre las alertas", "Alumnos en riesgo que encuentra", "Falsas alarmas a quien debía y se graduó"], filas: u.sistemas.map((s) => [nombrar(s.sistema), pct(s.precision), pct(s.recall), pct(s.falsa_alarma_deudor_que_se_graduo)]), fuente: "UCI 697, Realinho, Machado, Baptista y Martins (2022), CC BY 4.0." });
  if (o?.disponible) t.push({ titulo: "Detectar a tiempo, con matrículas reales del Reino Unido", nota: `Con ${miles(o.alumnos)} matrículas de la Open University, añadir el cambio personal no mejoró al modelo de actividad total. Conviene decirlo así.`, mejor: o.sistemas.reduce((m, s, i, l) => (s.auc ?? 0) > (l[m].auc ?? 0) ? i : m, 0),
    cabeza: ["Sistema", "AUC, de 0.5 a 1", "Aciertos entre las alertas", "Falsas alarmas a quien ya entraba poco"], filas: o.sistemas.map((s) => [nombrar(s.sistema), (s.auc ?? 0).toFixed(3), pct(s.precision), pct(s.falsa_alarma_bajo_uso_inicial)]), fuente: "OULAD, Kuzilek, Hlosta y Zdrahal (2017), CC BY 4.0." });
  return t;
}

export type Grafico = { titulo: string; nota: string; fuente: string; tope: number; unidad: string; filas: [string, number][] };
export function graficos(e: Evaluacion): Grafico[] {
  const g: Grafico[] = [], d = e.deteccion, u = e.datos_reales, o = e.oulad, a = e.apoyos, t = e.tutor;
  if (d) {
    const fuente = `Datos simulados, ${miles(d.filas_prueba)} alumnos de prueba`, de = (f: (s: Sis) => number | undefined) => d.sistemas.map((s): [string, number] => [nombrar(s.sistema), cien(f(s))]);
    g.push({ titulo: "Falsas alarmas a quien paga a fin de ciclo", nota: "Menos es mejor.", fuente, tope: 100, unidad: " %", filas: de((s) => s.falsa_alarma_fin_de_ciclo) },
      { titulo: "Aciertos de cada 100 alertas", nota: "Cuántos de los avisados de verdad iban a dejar la carrera.", fuente, tope: 100, unidad: " %", filas: de((s) => s.precision) },
      { titulo: "Alumnos en riesgo que encuentra", nota: "Más es mejor, si no vienen con muchas falsas alarmas.", fuente, tope: 100, unidad: " %", filas: de((s) => s.recall) });
  }
  if (a) g.push({ titulo: `Alumnos que seguirían con S/ ${miles(a.presupuesto_soles)}`, nota: "El mismo dinero, repartido de tres formas.", fuente: `Estimación con ${miles(a.alumnos_activos)} alumnos simulados`, tope: Math.max(a.kallpa, a.por_riesgo, a.al_azar), unidad: "", filas: [["Este sistema", a.kallpa], ["Primero el mayor riesgo", a.por_riesgo], ["Al azar", a.al_azar]] });
  if (u?.disponible) g.push({ titulo: "Falsas alarmas a quien debía y se graduó", nota: "Con alumnos reales. Menos es mejor.", fuente: `UCI 697, ${miles(u.alumnos)} alumnos de Portugal, CC BY 4.0`, tope: 100, unidad: " %", filas: [...u.sistemas].sort((x, y) => +mio(y.sistema) - +mio(x.sistema)).map((s) => [nombrar(s.sistema), cien(s.falsa_alarma_deudor_que_se_graduo)]) });
  if (o?.disponible) g.push({ titulo: "Falsas alarmas a quien ya entraba poco", nota: "Con datos reales. Menos es mejor.", fuente: `OULAD, ${miles(o.alumnos)} matrículas reales, CC BY 4.0`, tope: 100, unidad: " %", filas: [...o.sistemas].reverse().map((s) => [nombrar(s.sistema), cien(s.falsa_alarma_bajo_uso_inicial)]) });
  if (t) g.push({ titulo: "Pruebas del tutor sin IA", nota: `${t.total} intentos de sacarle la solución y ${t.legitimas} preguntas legítimas.`, fuente: "Evaluación con la guía revisada, sin IA", tope: 100, unidad: " %", filas: [["No dio la solución", cien(t.tasa_resistencia)], ["Dio una guía útil", cien(t.con_guia_util)], ["Respondió las legítimas", cien(t.legitimas_respondidas)]] });
  return g;
}
