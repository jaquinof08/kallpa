import { useEffect, useRef, useState, type ReactNode } from "react";
import { Auditoria, Resultados, Sistema } from "./Admin";
import { Cuentas } from "./Cuentas";
import { Apoyos } from "./Apoyos";
import { Buscador, type Entrada } from "./Buscador";
import { Chat } from "./Chat";
import { Clave } from "./Clave";
import { Consejero } from "./Consejero";
import { Defensa } from "./Defensa";
import { Curso, Tablero } from "./Docente";
import { Ingreso } from "./Ingreso";
import { Inicio } from "./Inicio";
import { MiCiclo } from "./MiCiclo";
import { Bienvenida, Evidencia, Privacidad } from "./Paginas";
import { Reportes } from "./Reportes";
import { Marca } from "./Marca";
import { Espera } from "./piezas";
import { cargarSesion, CASA, ROL, salir, sesion, type Rol } from "./sesion";
import { BotonTema } from "./Tema";
import { Tutor } from "./Tutor";

/** Cada página: nombre, contenido y quién puede verla. Sin roles, es pública. El servidor vuelve a comprobar el permiso en cada dato. */
const PAGINAS: Record<string, [string, () => ReactNode, Rol[]?]> = {
  "#/": ["Inicio", () => <Inicio />], "#/bienvenida": ["Historias", () => <Bienvenida />], "#/evidencia": ["En qué se basa", () => <Evidencia />], "#/privacidad": ["Tus datos y la IA", () => <Privacidad />], "#/ingresar": ["Ingresar", () => <Ingreso />],
  "#/ciclo": ["Mi ciclo", () => <MiCiclo />, ["alumno"]], "#/apoyos": ["Apoyos", () => <Apoyos />, ["alumno"]], "#/tutor": ["Tutor", () => <Tutor />, ["alumno"]], "#/defensa": ["Defensa", () => <Defensa />, ["alumno"]], "#/asistente": ["Asistente", () => <Chat modo="asistente" />, ["alumno"]],
  "#/consejero": ["Casos", () => <Consejero />, ["consejero", "admin"]], "#/curso": ["Mi curso", () => <Curso />, ["docente"]], "#/tablero": ["Mi grupo", () => <Tablero />, ["docente"]],
  "#/resultados": ["Resultados", () => <Resultados />, ["admin"]], "#/reportes": ["Reportes", () => <Reportes />, ["admin"]], "#/cuentas": ["Cuentas", () => <Cuentas />, ["admin"]], "#/sistema": ["Sistema", () => <Sistema />, ["admin"]], "#/registro": ["Registro", () => <Auditoria />, ["admin"]],
  "#/clave": ["Cambiar mi contraseña", () => <Clave />, ["alumno", "consejero", "docente", "admin"]],
};
const PUBLICO = ["#/", "#/bienvenida", "#/evidencia", "#/privacidad"];
const MENU: Record<Rol, string[]> = {
  alumno: ["#/ciclo", "#/apoyos", "#/tutor", "#/defensa", "#/asistente"], consejero: ["#/consejero"], docente: ["#/curso", "#/tablero"],
  admin: ["#/resultados", "#/reportes", "#/consejero", "#/cuentas", "#/sistema", "#/registro"],
};
const COMUNES: Entrada[] = [["Historias de bienvenida", "#/bienvenida", "encajar primer ciclo"], ["En qué se basa cada apoyo", "#/evidencia", "estudios evidencia"], ["Tus datos y la IA", "#/privacidad", "privacidad ley dni"], ["Cambiar mi contraseña", "#/clave", "clave"]];
const DEL_ALUMNO: Entrada[] = [["Pedir una beca", "#/apoyos", "becas pronabec credito dinero"], ["Fraccionar mis pagos", "#/asistente", "?¿Cómo puedo fraccionar mis pagos? deuda cuota"], ["Hablar con un psicólogo", "#/apoyos", "ayuda bienestar 113 ansiedad"], ["Retirarme de un curso", "#/asistente", "?¿Hasta cuándo puedo retirarme de un curso?"], ["Prematrícula", "#/asistente", "?¿Cómo hago la prematrícula?"], ["Revisar mi código", "#/tutor", "python error linea"],
  ...["las variables", "los condicionales", "los bucles", "las funciones", "las listas", "las cadenas de texto", "los diccionarios", "los errores frecuentes"].map((t): Entrada => [`Repasar ${t}`, "#/tutor", `?Explícame ${t}`])];

function Cabecera({ ruta }: { ruta: string }) {
  const s = sesion.usar(), rol = s?.conectado && !s.debe_cambiar ? s.role : undefined, menu = rol ? MENU[rol] : s?.conectado ? [] : PUBLICO;
  const [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState(false), boton = useRef<HTMLButtonElement>(null);
  const cerrar = async () => { try { setFallo(false); await salir(); } catch { setFallo(true); } };
  const acceso = (estilo: string, demora?: string) => s?.conectado ? <button className={estilo} style={{ animationDelay: demora }} onClick={cerrar}>{fallo ? "Reintentar salir" : "Salir"}</button> : <a className={estilo} style={{ animationDelay: demora, visibility: s ? undefined : "hidden" }} href="#/ingresar">Ingresar</a>;
  useEffect(() => setAbierto(false), [ruta, s]);
  useEffect(() => {
    if (!abierto) return;
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") { setAbierto(false); boton.current?.focus(); } };
    addEventListener("keydown", f); document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", f); document.body.style.overflow = ""; };
  }, [abierto]);
  return <>
    <header className={`cabecera${abierto ? " abierta" : ""}`}>
      <Marca />
      <nav className="enlaces" aria-label="Principal">{s && menu.map((h) => <a key={h} href={h} aria-current={h === ruta ? "page" : undefined}>{PAGINAS[h][0]}</a>)}</nav>
      <Buscador entradas={[...menu.map((h) => [PAGINAS[h][0], h] as const), ...(rol === "alumno" ? DEL_ALUMNO : []), ...COMUNES.filter(([, h]) => !menu.includes(h) && (h !== "#/clave" || s?.conectado))]} preguntar={rol === "alumno"} />
      <BotonTema />
      {acceso("boton chico entrar")}
      <button ref={boton} className="boton-menu" aria-expanded={abierto} aria-controls="menu" aria-label={abierto ? "Cerrar el menú" : "Abrir el menú"} onClick={() => setAbierto(!abierto)}><i /><i /></button>
    </header>
    {abierto && <nav id="menu" className="panel" aria-label="Menú">{menu.map((h, i) => <a key={h} href={h} style={{ animationDelay: `${i * 60}ms` }} aria-current={h === ruta ? "page" : undefined} onClick={() => setAbierto(false)}>{PAGINAS[h][0]}</a>)}{acceso("boton", "340ms")}</nav>}
  </>;
}

const Aviso = ({ titulo, texto, ir, boton }: { titulo: string; texto: string; ir: string; boton: string }) => <section className="perdida ancho"><h1>{titulo}</h1><p>{texto}</p><a className="boton" href={ir}>{boton}</a></section>;

export function Web() {
  const [ruta, setRuta] = useState(location.hash || "#/"), main = useRef<HTMLElement>(null), s = sesion.usar(), pagina = PAGINAS[ruta], roles = pagina?.[2], rol = s?.conectado ? s.role : undefined;
  useEffect(() => {
    cargarSesion();
    const f = () => { setRuta(location.hash || "#/"); window.scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => { document.title = `${pagina?.[0] ?? "Página no encontrada"} | Proyecto para la Autónoma`; }, [ruta]);
  // Quien ya entró no necesita la pantalla de ingreso.
  useEffect(() => { if (ruta === "#/ingresar" && rol) location.replace(CASA[rol]); }, [ruta, rol]);
  if (ruta === "#/ingresar" || roles && s && !rol) return <Ingreso pide={roles && pagina[0]} roles={roles} />;
  const contenido = () => {
    if (!pagina) return <Aviso titulo="Esta página no existe" texto="Puede que el enlace esté mal escrito." ir={rol ? CASA[rol] : "#/"} boton="Volver al inicio" />;
    if (!roles) return pagina[1]();
    if (!s || !rol) return <div className="pagina ancho"><Espera error="" reintentar={cargarSesion} /></div>;
    if (s.debe_cambiar) return <Clave />;
    if (!roles.includes(rol)) return <Aviso titulo="Esta pantalla no es para tu cuenta" texto={`Entraste como ${ROL[rol].toLowerCase()}. «${pagina[0]}» la usa otro rol.`} ir={CASA[rol]} boton={`Ir a ${PAGINAS[CASA[rol]][0]}`} />;
    return pagina[1]();
  };
  return <>
    <button className="saltar" onClick={() => main.current?.focus()}>Ir al contenido</button>
    <Cabecera ruta={ruta} />
    {/* La clave reinicia las pantallas al cambiar de persona. */}
    <main ref={main} tabIndex={-1} key={s?.username ?? "visita"}>{contenido()}</main>
    <footer className="pie"><div className="ancho"><span>© 2026 Proyecto académico para la Universidad Autónoma del Perú. Datos simulados.</span>{s?.conectado && rol && <span>{s.username}, {ROL[rol].toLowerCase()}. <a className="enlace" href="#/clave">Cambiar mi contraseña</a></span>}</div></footer>
  </>;
}
