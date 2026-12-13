import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

/** Fila de pestañas. Se recorre con las flechas del teclado. */
export function Pestanas<T extends string>({ nombre, opciones, valor, cambiar, children }: { nombre: string; opciones: readonly (readonly [T, string, number?])[]; valor: T; cambiar: (v: T) => void; children: ReactNode }) {
  const id = useId(), fila = useRef<HTMLDivElement>(null);
  const tecla = (e: KeyboardEvent) => {
    const i = opciones.findIndex(([v]) => v === valor), n = opciones.length;
    const j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); cambiar(opciones[j][0]); (fila.current?.children[j] as HTMLElement).focus();
  };
  return <>
    <div className="pestanas" role="tablist" aria-label={nombre} ref={fila} onKeyDown={tecla}>{opciones.map(([v, t, n]) => <button key={v} id={`${id}-${v}`} role="tab" aria-selected={v === valor} aria-controls={`${id}-panel`} tabIndex={v === valor ? 0 : -1} onClick={() => cambiar(v)}>{t}{n !== undefined && <i>{n}</i>}</button>)}</div>
    <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${valor}`}>{children}</div>
  </>;
}
