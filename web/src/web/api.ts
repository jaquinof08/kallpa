// El mismo servidor entrega la web y la API. X-KALLPA es su protección contra envíos desde otros sitios.
export async function api<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(ruta, { method: cuerpo === undefined ? "GET" : "POST", credentials: "same-origin", headers: { "X-KALLPA": "1", ...(cuerpo === undefined ? {} : { "Content-Type": "application/json" }) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }); }
  catch { throw new Error("No hay conexión con el servidor. Revisa tu internet e inténtalo otra vez."); }
  const d = await r.json().catch(() => null);
  if (!r.ok || d === null) throw new Error(typeof d?.detail === "string" ? d.detail : "El servidor no pudo completar la acción. Inténtalo otra vez.");
  return d as T;
}
export type Sesion = { conectado: boolean; username?: string; role?: string; debe_cambiar?: boolean };
