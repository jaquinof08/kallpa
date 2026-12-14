import { useSyncExternalStore } from "react";

// Lo que la web recuerda mientras la pestaña está abierta. Al salir se borra todo, para que no lo vea otra persona.
const inicios: (() => void)[] = [];
export function almacen<T>(inicial: T, privado = true) {
  let v = inicial;
  const avisos = new Set<() => void>(), leer = () => v;
  const poner = (x: T) => { v = x; avisos.forEach((f) => f()); };
  if (privado) inicios.push(() => poner(inicial));
  return { leer, poner, usar: () => useSyncExternalStore((f) => { avisos.add(f); return () => { avisos.delete(f); }; }, leer) };
}
export const olvidar = () => inicios.forEach((f) => f());

/** Pregunta escrita en el buscador que espera a que se abra el chat. */
export const consulta = almacen<{ modo: "tutor" | "asistente"; texto: string } | null>(null);
/** Código del alumno: lo comparten el tutor y la defensa. */
export const codigo = almacen("");
/** Curso elegido en el tutor, la defensa y las pantallas del docente. */
export const curso = almacen("");

export type Nivel = "alta" | "media" | "baja";
export const NIVEL: Record<Nivel, string> = { alta: "Entiende bien", media: "Entiende en parte", baja: "Necesita repasar" };
