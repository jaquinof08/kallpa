import { useSyncExternalStore } from "react";
import type { Nivel } from "./revisar";

// Memoria de la prueba: une las pantallas de los cuatro roles en esta pestaña. No se envía a nadie y se borra al cerrarla.
function almacen<T>(clave: string, inicial: T) {
  let v = inicial;
  try { const g = sessionStorage.getItem(clave); if (g) v = JSON.parse(g); } catch { /* se usa el valor inicial */ }
  const avisos = new Set<() => void>(), leer = () => v;
  return {
    leer,
    poner(x: T) { v = x; try { sessionStorage.setItem(clave, JSON.stringify(x)); } catch { /* sigue en memoria */ } avisos.forEach((f) => f()); },
    usar: () => useSyncExternalStore((f) => { avisos.add(f); return () => { avisos.delete(f); }; }, leer),
  };
}

/** Código del alumno de muestra en el resto de las pantallas. */
export const YO = "UA-10231";
export type Estado = "propuesto" | "aprobado" | "rechazado";
export const decisiones = almacen<Record<string, Estado>>("prueba-decisiones", {});
export const checkin = almacen<"" | "bien" | "ayuda" | "hablar">("prueba-checkin", "");
export type Defendido = { id: string; ejercicio: string; nivel: Nivel; codigo: string; qa: [string, string, Nivel][]; nueva?: boolean };
export const defendidos = almacen<Defendido[]>("prueba-defensas", []);
/** Pregunta escrita en el buscador que espera a que se abra el chat. */
export const consulta = almacen<{ modo: "tutor" | "asistente"; texto: string } | null>("prueba-consulta", null);
