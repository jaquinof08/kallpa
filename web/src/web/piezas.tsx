import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Sube 32 px y aparece una sola vez al entrar en pantalla. */
export function Aparece({ className, children }: { className?: string; children: ReactNode }) {
  const quieto = useReducedMotion();
  return <motion.section className={className} initial={{ opacity: 0, y: quieto ? 0 : 32 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.section>;
}

export function Barra({ nombre, texto, valor, hoy, tenue }: { nombre: string; texto: string; valor: number; hoy?: boolean; tenue?: boolean }) {
  return <div className={`barra${hoy ? " hoy" : tenue ? " tenue" : ""}`}><p><span>{nombre}</span><b>{texto}</b></p><div aria-hidden="true"><i style={{ transform: `scaleX(${valor / 100})` }} /></div></div>;
}
