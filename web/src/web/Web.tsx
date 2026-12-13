import { useEffect, useRef, useState, type ReactNode, type MouseEvent } from "react";
import { Auditoria, Resultados, Sistema } from "./Admin";
import { api, type Sesion } from "./api";
import { Cuentas } from "./Cuentas";
import { Apoyos } from "./Apoyos";
import { Buscador, type Entrada } from "./Buscador";
import { Chat } from "./Chat";
import { Consejero } from "./Consejero";
import { Defensa } from "./Defensa";
import { Curso, Tablero } from "./Docente";
import { Ingreso } from "./Ingreso";
import { Inicio } from "./Inicio";
import { MiCiclo } from "./MiCiclo";
import { TEMAS } from "./guia";
import { Bienvenida, Evidencia, Privacidad } from "./Paginas";
import { Reportes } from "./Reportes";
import { Marca } from "./Marca";
import { BotonTema } from "./Tema";
import { Tutor } from "./Tutor";

const PAGINAS: Record<string, [string, () => ReactNode]> = {
  "#/": ["Inicio", () => <Inicio />], "#/ciclo": ["Mi ciclo", () => <MiCiclo />], "#/apoyos": ["Apoyos", () => <Apoyos />], "#/tutor": ["Tutor", () => <Tutor />], "#/defensa": ["Defensa", () => <Defensa />], "#/asistente": ["Asistente", () => <Chat modo="asistente" />],
  "#/consejero": ["Casos", () => <Consejero />], "#/curso": ["Mi curso", () => <Curso />], "#/tablero": ["Mi grupo", () => <Tablero />],
  "#/resultados": ["Resultados", () => <Resultados />], "#/cuentas": ["Cuentas", () => <Cuentas />], "#/sistema": ["Sistema", () => <Sistema />], "#/registro": ["Registro", () => <Auditoria />],
  "#/reportes": ["Reportes", () => <Reportes />], "#/bienvenida": ["Historias de bienvenida", () => <Bienvenida />], "#/evidencia": ["En qué se basa", () => <Evidencia />], "#/privacidad": ["Tus datos y la IA", () => <Privacidad />],
  "#/ingresar": ["Ingresar", () => <Ingreso />],
};
const ALUMNO = ["#/", "#/ciclo", "#/apoyos", "#/tutor", "#/defensa", "#/asistente"];
const MENUS = [ALUMNO, ["#/consejero"], ["#/curso", "#/tablero"], ["#/resultados", "#/reportes", "#/cuentas", "#/sistema", "#/registro"]];
const menuDe = (ruta: string) => MENUS.find((m) => m.includes(ruta)) ?? ALUMNO;
const MAS: Entrada[] = [["Pedir una beca", "#/apoyos", "becas pronabec credito dinero"], ["Fraccionar mis pagos", "#/apoyos", "deuda cuota microayuda"], ["Hablar con un psicólogo", "#/apoyos", "ayuda bienestar 113 ansiedad"], ["Retirarme de un curso", "#/asistente", "plazo semana 10"], ["Prematrícula", "#/asistente", "matricula"], ["Revisar mi código", "#/tutor", "python error linea"],
  ["Entrar como consejero", "#/consejero", "rol casos"], ["Entrar como docente", "#/tablero", "rol profesor"], ["Entrar como administrador", "#/resultados", "rol admin reportes"],
  ["Historias de bienvenida", "#/bienvenida", "encajar primer ciclo"], ["En qué se basa cada apoyo", "#/evidencia", "estudios evidencia"], ["Tus datos y la IA", "#/privacidad", "privacidad ley dni"],
  ...TEMAS.map((t): Entrada => [`Repasar ${t.nombre.toLowerCase()}`, "#/tutor", `?Explícame el tema ${t.nombre.toLowerCase()}`])];

function Cabecera({ ruta }: { ruta: string }) {
  const [abierto, setAbierto] = useState(false), boton = useRef<HTMLButtonElement>(null), menu = menuDe(ruta), personal = menu !== ALUMNO, [fallo, setFallo] = useState(false), texto = !personal ? "Ingresar" : fallo ? "Reintentar salir" : "Salir";
  // Cierra la sesión real, si la hay, antes de dejar la pantalla.
  const salir = async (e: MouseEvent) => {
    if (!personal) return;
    e.preventDefault();
    try { if ((await api<Sesion>("/api/sesion")).conectado) await api("/api/logout", {}); setFallo(false); location.hash = "#/ingresar"; } catch { setFallo(true); }
  };
  useEffect(() => setAbierto(false), [ruta]);
  useEffect(() => {
    if (!abierto) return;
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") { setAbierto(false); boton.current?.focus(); } };
    addEventListener("keydown", f); document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", f); document.body.style.overflow = ""; };
  }, [abierto]);
  return <>
    <header className={`cabecera${abierto ? " abierta" : ""}`}>
      <Marca />
      <nav className="enlaces" aria-label="Principal">{menu.map((h) => <a key={h} href={h} aria-current={h === ruta ? "page" : undefined}>{PAGINAS[h][0]}</a>)}</nav>
      <Buscador entradas={[...menu.map((h) => [PAGINAS[h][0], h] as const), ...(personal ? [] : MAS)]} preguntar={!personal} />
      <BotonTema />
      <a className="boton chico entrar" href="#/ingresar" onClick={salir}>{texto}</a>
      <button ref={boton} className="boton-menu" aria-expanded={abierto} aria-controls="menu" aria-label={abierto ? "Cerrar el menú" : "Abrir el menú"} onClick={() => setAbierto(!abierto)}><i /><i /></button>
    </header>
    {abierto && <nav id="menu" className="panel" aria-label="Menú">{menu.map((h, i) => <a key={h} href={h} style={{ animationDelay: `${i * 60}ms` }} aria-current={h === ruta ? "page" : undefined} onClick={() => setAbierto(false)}>{PAGINAS[h][0]}</a>)}<a className="boton" style={{ animationDelay: "340ms" }} href="#/ingresar" onClick={salir}>{texto}</a></nav>}
  </>;
}

export function Web() {
  const [ruta, setRuta] = useState(location.hash || "#/"), main = useRef<HTMLElement>(null);
  useEffect(() => {
    const f = () => { setRuta(location.hash || "#/"); window.scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => { document.title = `${PAGINAS[ruta]?.[0] ?? "Página no encontrada"} | Proyecto para la Autónoma`; }, [ruta]);
  if (ruta === "#/ingresar") return PAGINAS[ruta][1]();
  const pagina = PAGINAS[ruta]?.[1]() ?? <section className="perdida ancho"><h1>Esta página no existe</h1><p>Puede que el enlace esté mal escrito.</p><a className="boton" href="#/">Volver al inicio</a></section>;
  return <>
    <button className="saltar" onClick={() => main.current?.focus()}>Ir al contenido</button>
    <Cabecera ruta={ruta} />
    <main ref={main} tabIndex={-1}>{pagina}</main>
    <footer className="pie"><div className="ancho">© 2026 Proyecto académico para la Universidad Autónoma del Perú. Datos simulados.</div></footer>
  </>;
}
