import { api, cuandoVenza } from "./api";
import { almacen, olvidar } from "./estado";

export type Rol = "alumno" | "consejero" | "docente" | "admin";
export type Sesion = { conectado: boolean; username?: string; role?: Rol; estudiante_id?: string | null; debe_cambiar?: boolean; ia?: boolean };
export const ROL: Record<Rol, string> = { alumno: "Alumno", docente: "Docente", consejero: "Consejero", admin: "Administrador" };
/** Primera pantalla de cada persona. */
export const CASA: Record<Rol, string> = { alumno: "#/ciclo", consejero: "#/consejero", docente: "#/curso", admin: "#/resultados" };
const FUERA: Sesion = { conectado: false };

/** null mientras no se sabe si hay una sesión abierta. */
export const sesion = almacen<Sesion | null>(null, false);
/** Aviso para la pantalla de ingreso. */
export const aviso = almacen("", false);

export async function cargarSesion() {
  try { sesion.poner(await api<Sesion>("/api/sesion")); } catch { sesion.poner(FUERA); }
}
export async function entrar(username: string, password: string) {
  await api("/api/login", { username, password });
  olvidar(); aviso.poner(""); await cargarSesion();
}
export async function salir() {
  // Si la sesión ya había vencido, igual se sale.
  if ((await api<Sesion>("/api/sesion")).conectado) await api("/api/logout", {});
  location.hash = "#/ingresar"; olvidar(); aviso.poner(""); sesion.poner(FUERA);
}
cuandoVenza(() => {
  if (!sesion.leer()?.conectado) return;
  olvidar(); aviso.poner("Tu sesión terminó. Vuelve a ingresar."); sesion.poner(FUERA);
});
