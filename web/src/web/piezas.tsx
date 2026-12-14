import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Sube 32 px y aparece una sola vez al entrar en pantalla. */
export function Aparece({ className, children }: { className?: string; children: ReactNode }) {
  const quieto = useReducedMotion();
  return <motion.section className={className} initial={{ opacity: 0, y: quieto ? 0 : 32 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.section>;
}

export function Barra({ nombre, texto, valor, hoy, tenue }: { nombre: string; texto: string; valor: number; hoy?: boolean; tenue?: boolean }) {
  return <div className={`barra${hoy ? " hoy" : tenue ? " tenue" : ""}`}><p><span>{nombre}</span><b>{texto}</b></p><div aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, Math.min(100, valor)) / 100})` }} /></div></div>;
}

/** Mientras llegan los datos, o si no llegaron. */
export function Espera({ error, reintentar }: { error: string; reintentar: () => void }) {
  return error ? <div className="vacio" role="alert"><p>{error}</p><button className="boton" onClick={reintentar}>Intentar otra vez</button></div>
    : <div className="cargando" role="status"><span className="oculto">Cargando</span><i /><i /><i /></div>;
}

/** Texto del servidor: párrafos, **negrita**, `código`, bloques de código y enlaces oficiales. Nunca se interpreta como HTML. */
export function Texto({ children }: { children: string }) {
  const enLinea = (t: string) => t.split(/(\*\*[^*]+\*\*|`[^`\n]+`|https:\/\/www\.(?:pronabec\.)?gob\.pe\/[^\s)]*[^\s).,;])/g).map((x, i) => i % 2 === 0 ? x
    : x.startsWith("**") ? <strong key={i}>{x.slice(2, -2)}</strong> : x.startsWith("`") ? <code key={i}>{x.slice(1, -1)}</code>
      : <a key={i} className="enlace" href={x} target="_blank" rel="noopener noreferrer">{x.replace("https://www.", "")}</a>);
  return <>{children.split(/```[^\n]*\n?/).map((parte, i) => i % 2 ? <pre key={i}><code>{parte.replace(/\n$/, "")}</code></pre>
    : parte.split("\n").filter((l) => l.trim()).map((l, k) => <p key={`${i}-${k}`}>{enLinea(l)}</p>))}</>;
}

export const soles = (n: number) => `S/ ${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, " ")}`;
export const cuando = (iso: string) => new Date(iso).toLocaleString("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
