import { useSyncExternalStore } from "react";

// Solo para la prueba: los pedidos se guardan en este navegador y no se envían a nadie.
const CLAVE = "kallpa-apoyos";
const leer = (): string[] => { try { const v = JSON.parse(localStorage.getItem(CLAVE) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
let pedidos = leer();
const avisos = new Set<() => void>();
const suscribir = (f: () => void) => { avisos.add(f); return () => { avisos.delete(f); }; };
export function alternar(id: string) {
  pedidos = pedidos.includes(id) ? pedidos.filter((x) => x !== id) : [...pedidos, id];
  localStorage.setItem(CLAVE, JSON.stringify(pedidos));
  avisos.forEach((f) => f());
}
export const usePedidos = () => useSyncExternalStore(suscribir, () => pedidos);
