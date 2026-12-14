import { useEffect, useState } from "react";
import { CheckCircle, Eye } from "@phosphor-icons/react";
import { Chat, decir, type Respuesta } from "./Chat";
import { ElegirCurso, useCurso } from "./Cursos";
import { Editor } from "./Editor";
import { codigo, consulta } from "./estado";
import { Pestanas } from "./Pestanas";
import { Texto } from "./piezas";

const EJEMPLO = "def sumar_pares(lista):\n    for n in lista:\n        total = 0\n        if n % 2 == 0:\n            total += n\n    return total";

function Revisor({ curso, conversar }: { curso: string; conversar: () => void }) {
  const mio = codigo.usar(), [r, setR] = useState<Respuesta | null>(null), [linea, setLinea] = useState(0), [ocupado, setOcupado] = useState(false);
  const revisar = async () => { setOcupado(true); setLinea(0); const x = await decir("tutor", curso, "Revisa mi código: ¿qué va bien y dónde miro?", mio.trim()); if (x) setR(x); setOcupado(false); };
  const cambiar = (v: string) => { codigo.poner(v); setR(null); setLinea(0); };
  const lista = r?.revision ?? [], mirar = lista.filter((h) => h.tipo !== "bien");
  return <div className="revisor">
    <section className="tarjeta"><h1>Revisa tu código</h1><p>Te digo qué ya está bien y en qué línea mirar. No escribo la corrección.</p>
      <Editor nombre="Tu código en Python" valor={mio} cambiar={cambiar} marcas={linea ? [linea] : mirar.map((h) => h.linea)} />
      <div className="fila"><button className="boton" disabled={mio.trim().length < 5 || ocupado} onClick={revisar}>{ocupado ? "Revisando" : "Revisar mi código"}</button>{mio.trim() ? <a className="enlace" href="#/defensa">Defender este código</a> : <button className="enlace" onClick={() => cambiar(EJEMPLO)}>Usar un ejemplo con error</button>}</div></section>
    <section className="tarjeta" aria-live="polite">{!r ? <div className="nada"><h2>Aquí verás la revisión</h2><p>Pega tu código en el editor. Nunca se ejecuta, solo se lee.</p></div> : <>
      <h2>{lista.length === 0 ? "Lo que dice el tutor" : mirar.length === 0 ? "No encontré errores comunes" : mirar.length === 1 ? "Hay una línea que mirar" : `Hay ${mirar.length} líneas que mirar`}</h2>
      {lista.length > 0 ? <ul className="hallazgos">{lista.map((h, i) => <li key={i} className={h.tipo === "bien" ? "" : "mira"}>{h.tipo === "bien" ? <CheckCircle size={24} /> : <Eye size={24} />}<div><button onClick={() => setLinea(h.linea)}>Línea {h.linea}</button><Texto>{h.texto}</Texto></div></li>)}</ul> : <div className="dice"><Texto>{r.respuesta}</Texto></div>}
      <div className="fila"><button className="boton claro" onClick={conversar}>Conversarlo con el tutor</button></div></>}</section>
  </div>;
}

export function Tutor() {
  const [v, setV] = useState<"hablar" | "codigo">("hablar"), pendiente = consulta.usar(), { lista, actual, espera } = useCurso();
  useEffect(() => { if (pendiente?.modo === "tutor") setV("hablar"); }, [pendiente]);
  if (!actual || !lista) return <div className="aula ancho"><h1 className="oculto">Tutor</h1>{espera}</div>;
  return <div className="aula ancho">
    <div className="contexto"><p><b>{actual.nombre}</b>Responde con la guía y el material de tu curso</p><ElegirCurso lista={lista} id={actual.id} /></div>
    <Pestanas nombre="Formas de usar el tutor" opciones={[["hablar", "Conversar"], ["codigo", "Revisar mi código"]] as const} valor={v} cambiar={setV}>{v === "hablar" ? <Chat key={actual.id} modo="tutor" curso={actual.id} /> : <Revisor key={actual.id} curso={actual.id} conversar={() => setV("hablar")} />}</Pestanas>
  </div>;
}
