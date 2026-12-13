import { useEffect, useState } from "react";
import { CheckCircle, Eye } from "@phosphor-icons/react";
import { Chat } from "./Chat";
import { Editor } from "./Editor";
import { consulta } from "./estado";
import { Pestanas } from "./Pestanas";
import { guardarCodigo, leerCodigo, revisar, type Hallazgo } from "./revisar";

function Revisor() {
  const [codigo, setCodigo] = useState(leerCodigo), [r, setR] = useState<Hallazgo[] | null>(null), [linea, setLinea] = useState(0), [explica, setExplica] = useState<number[]>([]);
  const limpiar = () => { setLinea(0); setExplica([]); };
  const cambiar = (v: string) => { setCodigo(v); guardarCodigo(v); setR(null); limpiar(); };
  const mirar = r?.filter((h) => !h.bien) ?? [];
  return <div className="revisor">
    <section className="tarjeta"><h1>Revisa tu código</h1><p>Te digo qué ya está bien y en qué línea mirar. No escribo la corrección.</p>
      <Editor nombre="Tu código en Python" valor={codigo} cambiar={cambiar} marcas={linea ? [linea] : mirar.map((h) => h.linea)} />
      <div className="fila"><button className="boton" disabled={!codigo.trim()} onClick={() => { setR(revisar(codigo)); limpiar(); }}>Revisar mi código</button><a className="enlace" href="#/defensa">Defender este código</a></div></section>
    <section className="tarjeta" aria-live="polite">{r === null ? <div className="nada"><h2>Aquí verás la revisión</h2><p>Pega tu código o usa el del ejemplo. Nunca se ejecuta, solo se lee.</p></div> : r.length === 0 ? <div className="nada"><h2>No reconocí nada todavía</h2><p>Esta prueba solo conoce los errores más comunes. Cuéntale tu duda al tutor en la pestaña Conversar.</p></div> : <>
      <h2>{mirar.length === 0 ? "No encontré errores comunes" : mirar.length === 1 ? "Hay una línea que mirar" : `Hay ${mirar.length} líneas que mirar`}</h2>
      <ul className="hallazgos">{r.map((h, i) => <li key={i} className={h.bien ? "" : "mira"}>{h.bien ? <CheckCircle size={24} /> : <Eye size={24} />}<div><button onClick={() => setLinea(h.linea)}>Línea {h.linea}</button><p>{h.bien || explica.includes(i) ? h.texto : h.pregunta}</p>{!h.bien && !explica.includes(i) && <button className="enlace" onClick={() => setExplica([...explica, i])}>No me sale, explícame más</button>}</div></li>)}</ul></>}</section>
  </div>;
}

// Curso y tema de muestra: tutor/silabo_prog1.json.
export function Tutor() {
  const [v, setV] = useState<"hablar" | "codigo">("hablar"), pendiente = consulta.usar();
  useEffect(() => { if (pendiente?.modo === "tutor") setV("hablar"); }, [pendiente]);
  return <div className="aula ancho">
    <p className="contexto"><b>Programación en Python</b>Responde con la guía y el sílabo de tu curso</p>
    <Pestanas nombre="Formas de usar el tutor" opciones={[["hablar", "Conversar"], ["codigo", "Revisar mi código"]] as const} valor={v} cambiar={setV}>{v === "hablar" ? <Chat modo="tutor" /> : <Revisor />}</Pestanas>
  </div>;
}
