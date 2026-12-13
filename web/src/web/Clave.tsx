import { useState, type FormEvent } from "react";
import { Check, Circle } from "@phosphor-icons/react";
import { Foto } from "./Foto";
import { Marca } from "./Marca";
import { BotonTema } from "./Tema";

// Reglas de /api/cambiar-clave. Nada de lo escrito sale de esta pantalla.
export function Clave() {
  const [a, setA] = useState(""), [b, setB] = useState(""), [error, setError] = useState(""), [listo, setListo] = useState(false);
  const reglas: [string, boolean][] = [["Tiene 12 caracteres o más", a.length >= 12], ["No contiene tu usuario, diego.prueba", a.length > 0 && !a.toLowerCase().includes("diego.prueba")], ["Las dos son iguales", a.length > 0 && a === b]];
  const guardar = (e: FormEvent) => { e.preventDefault(); if (reglas.some(([, ok]) => !ok)) return setError("Revisa las tres condiciones."); setA(""); setB(""); setListo(true); };
  return <main className="ingreso"><div className="retrato"><Foto foto="campus" pos={[0.5, 0.12]} alt="Campus Lima Sur de la Universidad Autónoma del Perú" /></div><div>
    <div className="arriba"><Marca /><BotonTema /></div>
    {listo ? <form onSubmit={(e) => { e.preventDefault(); location.hash = "#/ciclo"; }}><h1 role="status">Listo, así se vería</h1><p>En esta prueba no se guardó ninguna contraseña.</p><div><button className="boton">Ir a mi ciclo</button></div></form>
      : <form autoComplete="off" onSubmit={guardar} noValidate><h1>Crea tu contraseña</h1><p>La primera vez entras con una clave temporal que vence en 72 horas. Aquí la cambias por la tuya.</p>
        <label>Contraseña nueva<input type="password" autoComplete="off" value={a} onChange={(e) => { setA(e.target.value); setError(""); }} /></label>
        <label>Repítela<input type="password" autoComplete="off" value={b} onChange={(e) => { setB(e.target.value); setError(""); }} /></label>
        <ul className="reglas">{reglas.map(([t, ok]) => <li key={t} className={ok ? "ok" : ""}>{ok ? <Check size={16} weight="bold" /> : <Circle size={16} />}{t}<span className="oculto">{ok ? ", cumplida" : ", pendiente"}</span></li>)}</ul>
        <p className="error" role="alert">{error}</p><div><button className="boton">Guardar contraseña</button></div><small>Es una prueba. No escribas una contraseña que uses en otro sitio.</small></form>}
    <p><a className="enlace" href="#/ingresar">Volver a ingresar</a></p></div></main>;
}
