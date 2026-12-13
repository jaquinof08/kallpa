import { useEffect, useState, type FormEvent } from "react";
import { api, type Sesion } from "./api";

const ROLES: Record<string, string> = { alumno: "Alumno", docente: "Docente", consejero: "Consejero", admin: "Administrador" };
type Cuenta = { username: string; role: string; estudiante_id: string | null; estado: string };
type Nueva = { username: string; estudiante_id?: string | null; clave_temporal: string; vence_horas: number };

/** Cuentas reales: solo las ve y las crea quien entró como administrador. */
export function Cuentas() {
  const [yo, setYo] = useState<Sesion | null>(null), [lista, setLista] = useState<Cuenta[]>([]), [carreras, setCarreras] = useState<string[]>([]);
  const [usuario, setUsuario] = useState(""), [rol, setRol] = useState("alumno"), [carrera, setCarrera] = useState(""), [error, setError] = useState(""), [nueva, setNueva] = useState<Nueva | null>(null), [seguro, setSeguro] = useState(""), [copiada, setCopiada] = useState(false), [ocupado, setOcupado] = useState(false);
  const cargar = async () => {
    const r = await api<{ usuarios: Cuenta[]; carreras: string[] }>("/api/admin/usuarios");
    setLista(r.usuarios); setCarreras(r.carreras); setCarrera((c) => c || r.carreras[0]);
  };
  useEffect(() => { (async () => {
    try { const s = await api<Sesion>("/api/sesion"); if (s.role === "admin" && !s.debe_cambiar) await cargar(); setYo(s); }
    catch (x) { setError((x as Error).message); setYo({ conectado: false }); }
  })(); }, []);
  const hacer = async (ruta: string, cuerpo: unknown) => {
    setOcupado(true); setError(""); setSeguro(""); setCopiada(false);
    try { setNueva(await api<Nueva>(ruta, cuerpo)); setUsuario(""); await cargar(); }
    catch (x) { setError((x as Error).message); }
    setOcupado(false);
  };
  const crear = (e: FormEvent) => {
    e.preventDefault();
    if (!/^[a-z][a-z0-9_.-]{2,39}$/.test(usuario)) return setError("Usa entre 3 y 40 minúsculas, números, puntos o guiones, sin espacios ni tildes. Empieza con una letra.");
    hacer("/api/admin/usuarios", { username: usuario, role: rol, ...(rol === "alumno" ? { carrera } : {}) });
  };
  const cabeza = <header className="entrada"><h1>Cuentas</h1><p>No se guardan nombres reales, solo un usuario y un código. Las cuentas que crees aquí sirven para entrar.</p></header>;
  if (!yo) return <div className="pagina ancho">{cabeza}<p role="status">Cargando las cuentas</p></div>;
  if (yo.role !== "admin" || yo.debe_cambiar) return <div className="pagina ancho">{cabeza}<section className="tarjeta permiso"><h2>Entra como administrador para crear cuentas</h2><p>{error || "Solo un administrador puede crear cuentas y ver la lista."}</p><a className="boton" href="#/ingresar">Ingresar</a></section></div>;
  return <div className="pagina ancho">{cabeza}
    <div className="mesa">
      <ul className="filas">{lista.map((c) => <li key={c.username}><div><h3>{c.username}</h3><p>{ROLES[c.role] ?? c.role}{c.estudiante_id && `, ${c.estudiante_id}`}</p></div><span className={`etiqueta${c.estado === "activa" ? "" : " ojo"}`}>{c.estado[0].toUpperCase() + c.estado.slice(1)}</span>{c.username === yo.username ? <span>Tu cuenta</span> : <button className="enlace" disabled={ocupado} onBlur={() => setSeguro("")} onClick={() => seguro === c.username ? hacer(`/api/admin/usuarios/${encodeURIComponent(c.username)}/restablecer`, {}) : setSeguro(c.username)}>{seguro === c.username ? "Sí, cambiar" : "Nueva clave"}<span className="oculto"> para {c.username}</span></button>}</li>)}</ul>
      <aside className="columna">
        <div role="status">{nueva && <section className="tarjeta temporal"><h2>Clave temporal de {nueva.username}</h2><code>{nueva.clave_temporal}</code><button className="boton claro" onClick={() => navigator.clipboard.writeText(nueva.clave_temporal).then(() => setCopiada(true), () => setCopiada(false))}>{copiada ? "Copiada" : "Copiar"}</button><p>Cópiala ahora: se muestra una sola vez y vence en {nueva.vence_horas} horas. Con ella entra por Ingresar y crea su contraseña.</p></section>}</div>
        <form className="tarjeta campos" onSubmit={crear} noValidate><h2>Crear una cuenta</h2><label>Usuario<input value={usuario} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => { setUsuario(e.target.value.toLowerCase()); setError(""); }} /></label><label>Rol<select value={rol} onChange={(e) => setRol(e.target.value)}>{Object.entries(ROLES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>{rol === "alumno" && <><label>Carrera<select value={carrera} onChange={(e) => setCarrera(e.target.value)}>{carreras.map((c) => <option key={c}>{c}</option>)}</select></label><small>Empieza en primer ciclo, con 0 créditos y sin historial.</small></>}<p className="error" role="alert">{error}</p><button className="boton" disabled={ocupado}>{ocupado ? "Guardando" : "Crear cuenta"}</button></form>
        <a className="enlace" href="/sistema">Ir al sistema con mi cuenta</a>
      </aside>
    </div>
  </div>;
}
