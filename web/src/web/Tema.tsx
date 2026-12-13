import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Monitor, Moon, Sun } from "@phosphor-icons/react";

type Tema = "claro" | "oscuro" | "sistema";
const CLAVE = "kallpa-tema";
const OPCIONES = [["claro", "Claro", Sun], ["oscuro", "Nocturno", Moon], ["sistema", "Como mi equipo", Monitor]] as const;
const leer = (): Tema => { const t = localStorage.getItem(CLAVE); return t === "oscuro" || t === "sistema" ? t : "claro"; };

/** Sol y luna que giran, con menú de tres opciones, como en Nile University. */
export function BotonTema() {
  const [tema, setTema] = useState<Tema>(leer), [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null), boton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const q = matchMedia("(prefers-color-scheme: dark)");
    const f = () => document.documentElement.classList.toggle("oscuro", tema === "oscuro" || (tema === "sistema" && q.matches));
    f(); localStorage.setItem(CLAVE, tema); q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, [tema]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setAbierto(false); boton.current?.focus(); } };
    addEventListener("pointerdown", fuera); addEventListener("keydown", tecla, true);
    return () => { removeEventListener("pointerdown", fuera); removeEventListener("keydown", tecla, true); };
  }, [abierto]);
  return <div className="tema" ref={caja} onBlur={(e) => { if (e.relatedTarget && !caja.current?.contains(e.relatedTarget as Node)) setAbierto(false); }}>
    <button ref={boton} className="tema-boton" aria-label="Cambiar entre claro y nocturno" aria-expanded={abierto} aria-controls="tema-menu" onClick={() => setAbierto(!abierto)}><Sun size={20} /><Moon size={20} /></button>
    <div id="tema-menu" className="tema-menu" hidden={!abierto}>{OPCIONES.map(([v, t, Icono]) => <button key={v} aria-pressed={tema === v} onClick={() => { setTema(v); setAbierto(false); boton.current?.focus(); }}><Icono size={16} />{t}</button>)}</div>
  </div>;
}
