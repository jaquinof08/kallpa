import { useEffect } from "react";
import { usePide } from "./api";
import { curso } from "./estado";
import { Espera } from "./piezas";

type Curso = { id: string; nombre: string };
/** Curso con el que se trabaja. El tutor, la defensa y las pantallas del docente comparten la elección. */
export function useCurso() {
  const { datos, error, cargar } = usePide<Curso[]>("/api/cursos"), id = curso.usar(), actual = datos?.find((c) => c.id === id) ?? datos?.[0];
  useEffect(() => { if (actual && actual.id !== id) curso.poner(actual.id); }, [actual?.id, id]);
  return { lista: datos, actual, espera: datos?.length ? null : datos ? <div className="vacio"><p>Todavía no hay un curso para tu cuenta. Pídeselo al administrador.</p></div> : <Espera error={error} reintentar={cargar} /> };
}
export function ElegirCurso({ lista, id }: { lista: Curso[]; id: string }) {
  return lista.length < 2 ? null : <label className="elegir">Curso<select value={id} onChange={(e) => curso.poner(e.target.value)}>{lista.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>;
}
