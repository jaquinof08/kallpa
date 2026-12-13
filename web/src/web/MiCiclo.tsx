import { useState } from "react";
import { Clock, HandHeart } from "@phosphor-icons/react";
import { CHECKIN, COSTUMBRE, HOY, NUDOS, SEMANAS } from "../datos";
import { APOYOS } from "./Apoyos";
import { Foto } from "./Foto";
import { Pestanas } from "./Pestanas";
import { Barra } from "./piezas";
import { checkin, decisiones, YO } from "./estado";
import { alternar, usePedidos } from "./pedidos";

export function MiCiclo() {
  const elegido = checkin.usar(), r = CHECKIN.find((c) => c.id === elegido)?.respuesta, aprobado = decisiones.usar()[YO] === "aprobado", [v, setV] = useState<"viene" | "paso" | "apoyos">("viene");
  const hoy = SEMANAS[HOY - 1], pedidos = usePedidos(), mios = APOYOS.filter((a) => pedidos.includes(a.id));
  const plazos = SEMANAS.filter((s) => s.plazo && s.n > HOY), semanas = v === "viene" ? SEMANAS.filter((s) => s.n > HOY && s.n < 16 && s.corto) : SEMANAS.filter((s) => s.n < HOY && s.n > 1).reverse();
  return <div className="pagina ancho">
    <header className="entrada"><h1>Hola, Diego</h1><p>Ingeniería de Sistemas, sexto ciclo. Vas en la semana {HOY} de 16.</p></header>
    <div className="mesa">
      <div className="columna">
        <section className="seguir"><Foto foto="laptops" pos={[0.12, 0.45]} /><div><span className="etiqueta">Te quedó a medias</span><h2>{hoy.titulo}</h2><p>{hoy.texto}</p><pre aria-label="Tu código"><code>{"total = 0\nfor n in lista:\n"}<mark>{"    total = 0"}</mark>{"\n    if n % 2 == 0:\n        total += n"}</code></pre><a className="boton" href="#/tutor">{hoy.accion}</a></div></section>
        {aprobado && <section className="tarjeta aprobado"><HandHeart size={24} /><div><h2>Tu consejero aprobó una mentoría para ti</h2><p>Un tutor te acompaña con metas semanales. Puedes decir que no, sin dar explicaciones.</p></div></section>}
        <section><h2 className="oculto">Tu ciclo</h2>
          <Pestanas nombre="Tu ciclo" opciones={[["viene", "Lo que viene"], ["paso", "Lo que pasó"], ["apoyos", "Mis apoyos", mios.length]] as const} valor={v} cambiar={setV}>
            {v === "apoyos" ? mios.length ? <ul className="filas">{mios.map((a) => <li key={a.id}><div><h3>{a.nombre}</h3><p>En revisión. Una persona te responderá.</p></div><button className="enlace" onClick={() => alternar(a.id)}>Cancelar<span className="oculto"> {a.nombre}</span></button></li>)}</ul> : <div className="vacio"><p>Todavía no pides ningún apoyo.</p><a className="boton" href="#/apoyos">Ver los apoyos</a></div>
              : <ul className="filas">{semanas.map((s) => <li key={s.n}><span className={`semana${s.plazo && v === "viene" ? " plazo" : ""}`}><small>Semana</small>{s.n}</span><div><h3>{s.titulo}</h3><p>{s.texto}</p></div>{s.accion && <a className="enlace" href="#/asistente">{s.accion}</a>}</li>)}</ul>}
          </Pestanas></section>
      </div>
      <aside className="columna">
        <section className="tarjeta"><h2>Cómo vas este ciclo</h2>
          <Barra nombre="Clases y entregas, esta semana" texto={`${NUDOS[HOY - 1]} de ${COSTUMBRE}`} valor={NUDOS[HOY - 1] / COSTUMBRE * 100} hoy />
          <Barra nombre="La semana pasada" texto={`${NUDOS[HOY - 2]} de ${COSTUMBRE}`} valor={NUDOS[HOY - 2] / COSTUMBRE * 100} />
          <Barra nombre="Créditos aprobados" texto="118 de 200" valor={59} /></section>
        <section className="tarjeta preguntar"><h2>¿Cómo te sientes?</h2><p>Notamos que esta semana hiciste menos que de costumbre. Queremos preguntarte a ti primero.</p><div aria-live="polite">{r ? <p className="respuesta">{r} <button className="enlace" onClick={() => checkin.poner("")}>Cambiar mi respuesta</button><small>En esta prueba no se avisa a nadie. Tu respuesta aparece en la pantalla del consejero.</small></p> : <div className="opciones">{CHECKIN.map((c) => <button key={c.id} className="boton claro" onClick={() => checkin.poner(c.id)}>{c.boton}</button>)}</div>}</div><small>Si te sientes muy mal, llama gratis a la <a href="tel:113">Línea 113, opción 5</a>.</small></section>
        <section className="tarjeta"><h2>Próximos plazos</h2><ul className="plazos">{plazos.map((s) => <li key={s.n}><Clock size={20} /><div><b>{s.corto}</b><span>Semana {s.n}</span></div></li>)}</ul></section>
      </aside>
    </div>
  </div>;
}
