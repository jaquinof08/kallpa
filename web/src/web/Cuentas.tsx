import { useState, type FormEvent } from "react";
import { api, usePide } from "./api";
import { Espera } from "./piezas";
import { ROL as ROLES, sesion } from "./sesion";

type Cuenta = { username: string; role: keyof typeof ROLES; estudiante_id: string | null; estado: string };
type Nueva = { username: string; estudiante_id?: string | null; clave_temporal: string; vence_horas: number };

/** Cuentas reales: solo las ve y las crea quien entró como administrador. */
export function Cuentas() {
  const yo = sesion.usar(), { datos, error: caida, cargar } = usePide<{ usuarios: Cuenta[]; carreras: string[] }>("/api/admin/usuarios"), lista = datos?.usuarios ?? [], carreras = datos?.carreras ?? [];
  const [usuario, setUsuario] = useState(""), [rol, setRol] = useState("alumno"), [carrera, setCarrera] = useState(""), [error, setError] = useState(""), [nueva, setNueva] = useState<Nueva | null>(null), [seguro, setSeguro] = useState(""), [copiada, setCopiada] = useState(false), [ocupado, setOcupado] = useState(false);
  const hacer = async (ruta: string, cuerpo: unknown) => {
    setOcupado(true); setError(""); setSeguro(""); setCopiada(false);
    try { setNueva(await api<Nueva>(ruta, cuerpo)); setUsuario(""); await cargar(); }
    catch (x) { setError((x as Error).message); }
    setOcupado(false);
  };
  const crear = (e: FormEvent) => {
    e.preventDefault();
    if (!/^[a-z][a-z0-9_.-]{2,39}$/.test(usuario)) return setError("Usa entre 3 y 40 minúsculas, números, puntos o guiones, sin espacios ni tildes. Empieza con una letra.");
    hacer("/api/admin/usuarios", { username: usuario, role: rol, ...(rol === "alumno" ? { carrera: carrera || carreras[0] } : {}) });
  };
  const cabeza = <header className="entrada"><h1>Cuentas</h1><p>No se guardan nombres reales, solo un usuario y un código. Las cuentas que crees aquí sirven para entrar.</p></header>;
  if (!datos) return <div className="pagina ancho">{cabeza}<Espera error={caida} reintentar={cargar} /></div>;
  return <div className="pagina ancho">{cabeza}
    <div className="mesa">
      <ul className="filas">{lista.map((c) => <li key={c.username}><div><h3>{c.username}</h3><p>{ROLES[c.role]}{c.estudiante_id && `, ${c.estudiante_id}`}</p></div><span className={`etiqueta${c.estado === "activa" ? "" : " ojo"}`}>{c.estado[0].toUpperCase() + c.estado.slice(1)}</span>{c.username === yo?.username ? <span>Tu cuenta</span> : <button className="enlace" disabled={ocupado} onBlur={() => setSeguro("")} onClick={() => seguro === c.username ? hacer(`/api/admin/usuarios/${encodeURIComponent(c.username)}/restablecer`, {}) : setSeguro(c.username)}>{seguro === c.username ? "Sí, cambiar" : "Nueva clave"}<span className="oculto"> para {c.username}</span></button>}</li>)}</ul>
      <aside className="columna">
        <div role="status">{nueva && <section className="tarjeta temporal"><h2>Clave temporal de {nueva.username}</h2><code>{nueva.clave_temporal}</code><button className="boton claro" onClick={() => navigator.clipboard.writeText(nueva.clave_temporal).then(() => setCopiada(true), () => setCopiada(false))}>{copiada ? "Copiada" : "Copiar"}</button><p>Cópiala ahora: se muestra una sola vez y vence en {nueva.vence_horas} horas. Con ella entra por Ingresar y crea su contraseña.</p></section>}</div>
        <form className="tarjeta campos" onSubmit={crear} noValidate><h2>Crear una cuenta</h2><label>Usuario<input value={usuario} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => { setUsuario(e.target.value.toLowerCase()); setError(""); }} /></label><label>Rol<select value={rol} onChange={(e) => setRol(e.target.value)}>{Object.entries(ROLES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>{rol === "alumno" && <><label>Carrera<select value={carrera} onChange={(e) => setCarrera(e.target.value)}>{carreras.map((c) => <option key={c}>{c}</option>)}</select></label><small>Empieza en primer ciclo, con 0 créditos y sin historial.</small></>}<p className="error" role="alert">{error}</p><button className="boton" disabled={ocupado}>{ocupado ? "Guardando" : "Crear cuenta"}</button></form>
      </aside>
    </div>
  </div>;
}
