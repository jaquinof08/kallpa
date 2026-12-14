import { useRef, useState, type FormEvent } from "react";
import { Foto } from "./Foto";
import { Marca } from "./Marca";
import { aviso, CASA, entrar, ROL, sesion, type Rol } from "./sesion";
import { BotonTema } from "./Tema";

const DEMO = [["alumno1", "Alumno"], ["consejero1", "Consejero"], ["docente1", "Docente"]] as const;

/** `pide` es la pantalla privada que se quiso abrir sin haber ingresado. Al entrar se vuelve a ella. */
export function Ingreso({ pide, roles }: { pide?: string; roles?: Rol[] }) {
  const campoClave = useRef<HTMLInputElement>(null), dicho = aviso.usar();
  const [usuario, setUsuario] = useState(""), [clave, setClave] = useState(""), [error, setError] = useState(""), [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!usuario.trim() || !clave) return setError("Escribe tu usuario y tu contraseña.");
    setEnviando(true); setError("");
    try {
      await entrar(usuario.trim().toLowerCase(), clave);
      const rol = sesion.leer()?.role;
      if (!rol) throw new Error("Tu navegador no guardó la sesión. Permite las cookies de este sitio e inténtalo otra vez.");
      if (!roles?.includes(rol)) location.hash = CASA[rol];
    } catch (x) { setError((x as Error).message); setClave(""); setEnviando(false); }
  };
  const para = roles?.length === 1 ? ` como ${ROL[roles[0]].toLowerCase()}` : "";
  return <main className="ingreso">
    <div className="retrato"><Foto foto="campus" pos={[0.5, 0.12]} alt="Campus Lima Sur de la Universidad Autónoma del Perú" /></div>
    <div>
      <div className="arriba"><Marca /><BotonTema /></div>
      <form onSubmit={enviar} noValidate>
        <h1>Ingresar</h1>
        <p>{dicho || (pide ? `Para abrir «${pide}», ingresa${para}.` : "Proyecto académico para la Universidad Autónoma del Perú. No es su campus virtual.")}</p>
        <div className="demo" role="group" aria-label="Usar una cuenta de demostración"><span>Cuentas de demostración</span><div>{DEMO.map(([u, t]) => <button key={u} type="button" aria-pressed={usuario === u} onClick={() => { setUsuario(u); setError(""); campoClave.current?.focus(); }}>{t}</button>)}</div></div>
        <label>Usuario<input value={usuario} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => { setUsuario(e.target.value); setError(""); }} /></label>
        <label>Contraseña<input ref={campoClave} type="password" autoComplete="current-password" value={clave} onChange={(e) => { setClave(e.target.value); setError(""); }} /></label>
        <p className="error" role="alert">{error}</p>
        <div><button className="boton" disabled={enviando}>{enviando ? "Entrando" : "Entrar"}</button></div>
        <small>Si te dieron una clave temporal, escríbela aquí. Después crearás tu propia contraseña.</small>
      </form>
      <small>¿Solo quieres conocer el proyecto? <a className="enlace" href="#/">Ir al inicio</a></small>
    </div>
  </main>;
}
