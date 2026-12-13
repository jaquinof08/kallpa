import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { consulta } from "./estado";

const limpio = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Cada entrada: texto, dirección y otras palabras con las que se encuentra. Si empiezan con "?", son una pregunta para el chat. */
export type Entrada = readonly [string, string, string?];

/** Se abre con el botón o con Ctrl + K. */
export function Buscador({ entradas, preguntar }: { entradas: Entrada[]; preguntar: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), [q, setQ] = useState(""), [i, setI] = useState(0);
  const halla = entradas.filter(([t, , mas = ""]) => limpio(q).split(/\s+/).every((p) => limpio(`${t} ${mas}`).includes(p)));
  const libre = q.trim(), lista: Entrada[] = preguntar && libre.length > 2 ? [...halla, [`Preguntar al tutor: ${libre}`, "#/tutor", "?"], [`Preguntar al asistente: ${libre}`, "#/asistente", "?"]] : halla;
  const abrir = () => { setQ(""); setI(0); if (!ref.current?.open) ref.current?.showModal(); };
  useEffect(() => {
    const f = (e: globalThis.KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); abrir(); } };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, []);
  const ir = (x?: Entrada) => {
    if (!x) return;
    if (x[2]?.startsWith("?")) consulta.poner({ modo: x[1] === "#/tutor" ? "tutor" : "asistente", texto: x[2].slice(1) || libre });
    ref.current?.close(); location.hash = x[1];
  };
  const tecla = (e: KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); ir(lista[i]); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setI((x) => (x + (e.key === "ArrowDown" ? 1 : -1) + lista.length) % Math.max(lista.length, 1)); }
  };
  return <>
    <button className="tema-boton" aria-label="Buscar, Ctrl más K" onClick={abrir}><MagnifyingGlass size={20} /></button>
    <dialog ref={ref} className="buscador" aria-label="Buscar" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}><div>
      <input autoFocus role="combobox" aria-expanded="true" aria-controls="hallados" aria-activedescendant={lista[i] ? `h${i}` : undefined} aria-label="¿Qué buscas?" placeholder="¿Qué buscas?" value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} onKeyDown={tecla} />
      <ul id="hallados" role="listbox" aria-label="Resultados">{lista.map((x, k) => <li key={x[0]} id={`h${k}`} role="option" aria-selected={k === i} onPointerMove={() => setI(k)} onClick={() => ir(x)}>{x[0]}</li>)}</ul>
      {!lista.length && <p>No encontré nada con esas palabras.</p>}</div></dialog>
  </>;
}
