import { useRef, useState, type FormEvent } from "react";
import { ChalkboardTeacher, GearSix, HandHeart, Student } from "@phosphor-icons/react";
import { api, type Sesion } from "./api";
import { Foto } from "./Foto";
import { Marca } from "./Marca";
import { BotonTema } from "./Tema";

const ROLES = [["#/ciclo", "Alumno", Student], ["#/consejero", "Consejero", HandHeart], ["#/curso", "Docente", ChalkboardTeacher], ["#/resultados", "Administrador", GearSix]] as const;

const DEMO = [["alumno1", "Alumno"], ["consejero1", "Consejero"], ["docente1", "Docente"]] as const;

export function Ingreso() {
  const campoClave = useRef<HTMLInputElement>(null);
  const [usuario, setUsuario] = useState(""), [clave, setClave] = useState(""), [error, setError] = useState(""), [enviando, setEnviando] = useState(false);
  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    if (!usuario.trim() || !clave) return setError("Escribe tu usuario y tu contraseña.");
    setEnviando(true); setError("");
    try {
      const s = await api<Sesion>("/api/login", { username: usuario.trim().toLowerCase(), password: clave });
      // Las cuentas viven en /sistema, que también pide cambiar la clave temporal.
      if (s.role === "admin" && !s.debe_cambiar) location.hash = "#/cuentas"; else location.assign("/sistema");
    } catch (x) { setError((x as Error).message); setClave(""); setEnviando(false); }
  };
  return <main className="ingreso">
    <div className="retrato"><Foto foto="campus" pos={[0.5, 0.12]} alt="Campus Lima Sur de la Universidad Autónoma del Perú" /></div>
    <div>
      <div className="arriba"><Marca /><BotonTema /></div>
      <form onSubmit={entrar} noValidate>
        <h1>Ingresar</h1>
        <p>Proyecto académico para la Universidad Autónoma del Perú. No es su campus virtual.</p>
        <div className="demo" role="group" aria-label="Usar una cuenta de demostración"><span>Cuentas de demostración</span><div>{DEMO.map(([u, t]) => <button key={u} type="button" aria-pressed={usuario === u} onClick={() => { setUsuario(u); setError(""); campoClave.current?.focus(); }}>{t}</button>)}</div></div>
        <label>Usuario<input value={usuario} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => { setUsuario(e.target.value); setError(""); }} /></label>
        <label>Contraseña<input ref={campoClave} type="password" autoComplete="current-password" value={clave} onChange={(e) => { setClave(e.target.value); setError(""); }} /></label>
        <p className="error" role="alert">{error}</p>
        <div><button className="boton" disabled={enviando}>{enviando ? "Entrando" : "Entrar"}</button></div>
        <small>Si te dieron una clave temporal, escríbela aquí. Después crearás tu propia contraseña.</small>
      </form>
      <nav className="mirar" aria-labelledby="mirar"><p id="mirar">¿No tienes cuenta? Mira pantallas de muestra, sin ingresar.</p><div>{ROLES.map(([h, t, Icono]) => <a key={h} href={h}><Icono size={24} />{t}</a>)}</div></nav>
    </div>
  </main>;
}
