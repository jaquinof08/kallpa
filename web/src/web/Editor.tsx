import { useRef } from "react";

/** Editor sencillo con números de línea. `marcas` pinta las líneas que hay que mirar. */
export function Editor({ valor, cambiar, marcas = [], nombre }: { valor: string; cambiar: (v: string) => void; marcas?: number[]; nombre: string }) {
  const nums = useRef<HTMLOListElement>(null);
  return <div className="editor"><ol ref={nums} aria-hidden="true">{valor.split("\n").map((_, i) => <li key={i} className={marcas.includes(i + 1) ? "marca" : undefined}>{i + 1}</li>)}</ol>
    <textarea aria-label={nombre} placeholder="Pega aquí tu código" value={valor} wrap="off" spellCheck={false} autoCapitalize="off" maxLength={4000} onChange={(e) => cambiar(e.target.value)} onScroll={(e) => { if (nums.current) nums.current.scrollTop = e.currentTarget.scrollTop; }} /></div>;
}
