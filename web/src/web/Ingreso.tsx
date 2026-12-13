import { useState, type FormEvent } from "react";
import { ChalkboardTeacher, GearSix, HandHeart, Student } from "@phosphor-icons/react";
import { Foto } from "./Foto";
import { Marca } from "./Marca";
import { BotonTema } from "./Tema";

const ROLES = [["#/ciclo", "Alumno", Student], ["#/consejero", "Consejero", HandHeart], ["#/curso", "Docente", ChalkboardTeacher], ["#/resultados", "Administrador", GearSix]] as const;

export function Ingreso() {
  const [rol, setRol] = useState<string>("#/ciclo"), entrar = (e: FormEvent) => { e.preventDefault(); location.hash = rol; };
  return <main className="ingreso">
    <div className="retrato"><Foto foto="campus" pos={[0.5, 0.12]} alt="Campus Lima Sur de la Universidad Autónoma del Perú" /></div>
    <div>
      <div className="arriba"><Marca /><BotonTema /></div>
      <form autoComplete="off" onSubmit={entrar}>
        <h1>Ingresar</h1>
        <p>Proyecto académico para la Universidad Autónoma del Perú. No es su campus virtual.</p>
        <fieldset><legend>¿Con qué rol quieres entrar?</legend>{ROLES.map(([h, t, Icono]) => <label key={h}><input type="radio" name="rol" value={h} checked={rol === h} onChange={() => setRol(h)} /><Icono size={24} />{t}</label>)}</fieldset>
        <label>Usuario<input type="text" /></label>
        <label>Contraseña<input type="password" autoComplete="off" /></label>
        <div><button className="boton">Entrar</button></div>
        <small>Esta pantalla es una prueba. Entra sin escribir tus datos: no se envían ni se guardan.</small>
      </form>
      <div className="real"><p>¿Tienes una cuenta de prueba? El sistema con tutor de IA y base de datos funciona aparte.</p><a className="boton claro" href="/sistema">Abrir el sistema</a></div>
      <p>¿Te dieron una clave temporal? <a className="enlace" href="#/clave">Crea tu contraseña</a></p>
    </div>
  </main>;
}
