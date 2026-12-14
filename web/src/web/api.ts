// El mismo servidor entrega la web y la API. X-KALLPA es su protección contra envíos desde otros sitios.
import { useCallback, useEffect, useRef, useState } from "react";

let alVencer = () => {};
/** Qué hacer cuando el servidor dice que la sesión terminó. */
export const cuandoVenza = (f: () => void) => { alVencer = f; };

export async function api<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(ruta, { method: cuerpo === undefined ? "GET" : "POST", credentials: "same-origin", headers: { "X-KALLPA": "1", ...(cuerpo === undefined ? {} : { "Content-Type": "application/json" }) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }); }
  catch { throw new Error("No hay conexión con el servidor. Revisa tu internet e inténtalo otra vez."); }
  const d = await r.json().catch(() => null);
  if (r.status === 401 && ruta !== "/api/login" && ruta !== "/api/cambiar-clave") alVencer();
  if (!r.ok || d === null) throw new Error(typeof d?.detail === "string" ? d.detail : "El servidor no pudo completar la acción. Inténtalo otra vez.");
  return d as T;
}

/** Pide datos al abrir la pantalla. Si cambia la ruta, descarta la respuesta anterior. Con null no pide nada. */
export function usePide<T>(ruta: string | null) {
  const [datos, setDatos] = useState<T | null>(null), [error, setError] = useState(""), turno = useRef(0);
  const cargar = useCallback(async () => {
    const n = ++turno.current;
    if (!ruta) return;
    try { const d = await api<T>(ruta); if (n === turno.current) { setDatos(d); setError(""); } }
    catch (e) { if (n === turno.current) setError((e as Error).message); }
  }, [ruta]);
  useEffect(() => { cargar(); return () => { turno.current++; }; }, [cargar]);
  return { datos, error, cargar, setDatos };
}
