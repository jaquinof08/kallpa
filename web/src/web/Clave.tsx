import { useState, type FormEvent } from "react";
import { CheckCircle, Circle } from "@phosphor-icons/react";
import { api } from "./api";
import { cargarSesion, CASA, sesion } from "./sesion";

/** Cambio de contraseña. Es obligatorio cuando se entra con una clave temporal. */
export function Clave() {
  const s = sesion.usar(), temporal = !!s?.debe_cambiar, usuario = s?.username ?? "";
  const [actual, setActual] = useState(""), [nueva, setNueva] = useState(""), [otra, setOtra] = useState(""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [listo, setListo] = useState(false);
  const reglas: [string, boolean][] = [["Tiene 12 caracteres o más", nueva.length >= 12], ["No contiene tu usuario", nueva.length > 0 && !nueva.toLowerCase().includes(usuario.toLowerCase())], ["Es distinta de la actual", nueva.length > 0 && nueva !== actual], ["Las dos coinciden", nueva.length > 0 && nueva === otra]];
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!actual) return setError(temporal ? "Escribe la clave temporal con la que entraste." : "Escribe tu contraseña actual.");
    if (reglas.some(([, ok]) => !ok)) return setError("Revisa las reglas que faltan.");
    setOcupado(true); setError("");
    try {
      await api("/api/cambiar-clave", { actual, nueva });
      setActual(""); setNueva(""); setOtra("");
      if (temporal) { await cargarSesion(); if (s?.role) location.hash = CASA[s.role]; } else setListo(true);
    } catch (x) { setError((x as Error).message); }
    setOcupado(false);
  };
  return <div className="pagina ancho clave">
    <header className="entrada"><h1>{temporal ? "Crea tu contraseña" : "Cambia tu contraseña"}</h1><p>{temporal ? "Entraste con una clave temporal. Cámbiala por una que solo sepas tú para continuar." : "Al cambiarla se cierran tus sesiones en otros equipos."}</p></header>
    {listo ? <section className="tarjeta permiso" role="status"><h2>Contraseña cambiada</h2><p>La próxima vez entra con la nueva.</p><a className="boton" href={s?.role ? CASA[s.role] : "#/"}>Volver</a></section>
      : <form className="tarjeta campos" onSubmit={guardar} noValidate>
        <input className="oculto" type="text" name="username" autoComplete="username" value={usuario} readOnly tabIndex={-1} aria-hidden="true" />
        <label>{temporal ? "Clave temporal" : "Contraseña actual"}<input type="password" autoComplete="current-password" value={actual} onChange={(e) => { setActual(e.target.value); setError(""); }} /></label>
        <label>Contraseña nueva<input type="password" autoComplete="new-password" maxLength={200} aria-describedby="reglas" value={nueva} onChange={(e) => { setNueva(e.target.value); setError(""); }} /></label>
        <label>Repite la contraseña nueva<input type="password" autoComplete="new-password" maxLength={200} value={otra} onChange={(e) => { setOtra(e.target.value); setError(""); }} /></label>
        <ul className="reglas" id="reglas">{reglas.map(([t, ok]) => <li key={t} className={ok ? "ok" : ""}>{ok ? <CheckCircle size={20} weight="fill" /> : <Circle size={20} />}{t}<span className="oculto">{ok ? ", listo" : ", falta"}</span></li>)}</ul>
        <p className="error" role="alert">{error}</p>
        <div className="fila"><button className="boton" disabled={ocupado}>{ocupado ? "Guardando" : "Guardar contraseña"}</button></div>
      </form>}
  </div>;
}
