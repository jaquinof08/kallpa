import { useState } from "react";
import { api, usePide } from "./api";
import { Pestanas } from "./Pestanas";
import { Barra, Espera, soles } from "./piezas";

type Estado = "propuesto" | "aprobado" | "rechazado";
type Caso = {
  id: number; estudiante_id: string; carrera: string; ciclo: number; riesgo: number; motivos: string[]; aclaraciones: string[]; medida: { nombre: string; costumbre: number; ahora: number } | null;
  apoyo: string; apoyo_nombre: string; referencia: string; con_recordatorio: boolean; explicacion: string | null; becas_sugeridas: string[]; beneficio_estimado: number; costo_soles: number; checkin: string; nota: string | null; decidido_por: string | null;
};
type Resumen = Partial<Record<Estado, { casos: number; soles: number }>> & { recordatorios_por_aprobar: number; por_apoyo: Record<string, number>; presupuesto: number };
type Pagina = { casos: Caso[]; total: number; resumen: Resumen };
type Pedido = { id: number; estudiante_id: string | null; nivel: string; nivel_texto: string; motivo: string | null };
const APOYOS: Record<string, string> = { mentoria: "Mentoría", microayuda: "Microayuda", bienvenida: "Bienvenida", recordatorio: "Recordatorio", ninguno: "Sin apoyo propuesto" };
const DIJO: Record<string, string> = { bien: "Dice que va bien", ayuda: "Marcó que le vendría bien ayuda", hablar: "Quiere hablar con alguien" };
const VACIO: Record<Estado, string> = { propuesto: "No queda nada pendiente. Los casos nuevos aparecerán aquí.", aprobado: "Aquí verás los apoyos que apruebes.", rechazado: "Aquí verás los apoyos que rechaces." };
const PASO = 10;
// El motivo que ya se ve en las barras no se repite en texto.
const EN_BARRAS: Record<string, string> = { Asistencia: "Su asistencia bajó", Entregas: "Entrega menos" };

export function Consejero() {
  const [v, setV] = useState<Estado>("propuesto"), [filtro, setFiltro] = useState("todos");
  const ruta = `/api/consejero/casos?estado=${v}&apoyo=${filtro}&limite=${PASO}`;
  const { datos, error, cargar, setDatos } = usePide<Pagina>(ruta), pedidos = usePide<Pedido[]>("/api/consejero/derivaciones");
  const [notas, setNotas] = useState<Record<number, string>>({}), [falla, setFalla] = useState(""), [ocupado, setOcupado] = useState(0), [seguro, setSeguro] = useState(false), [todos, setTodos] = useState(false);
  const [ultimo, setUltimo] = useState<{ texto: string; caso?: Caso } | null>(null);
  const resumen = datos?.resumen, cuantos = (e: Estado) => resumen?.[e]?.casos ?? 0, faltan = cuantos("propuesto");
  // Al cambiar de pestaña o de filtro, la lista anterior deja de valer (total -1) hasta que llega la nueva.
  const cambiar = (e: Estado, f: string) => { if (e === v && f === filtro) return; setV(e); setFiltro(f); setUltimo(null); setFalla(""); setDatos(datos && { ...datos, casos: [], total: -1 }); };
  const hacer = async (n: number, f: () => Promise<void>) => { setOcupado(n); setFalla(""); try { await f(); } catch (e) { setFalla((e as Error).message); } setOcupado(0); };
  const decidir = (c: Caso, decision: Estado) => hacer(c.id, async () => {
    const r = await api<{ resumen: Resumen }>(`/api/consejero/casos/${c.id}/decision`, { decision, nota: notas[c.id] ?? "" });
    setUltimo(decision === "propuesto" ? { texto: `${c.estudiante_id} volvió a la lista por revisar.` } : { texto: `${decision === "aprobado" ? "Aprobaste" : "Rechazaste"}: ${APOYOS[c.apoyo] ?? c.apoyo_nombre}, ${c.estudiante_id}.`, caso: c });
    setDatos((d) => d && { ...d, casos: d.casos.filter((x) => x.id !== c.id), total: d.total - 1, resumen: r.resumen });
  });
  const deshacer = (c: Caso) => hacer(c.id, async () => { await api(`/api/consejero/casos/${c.id}/decision`, { decision: "propuesto" }); setUltimo(null); await cargar(); });
  // Se pide desde lo que hay en pantalla: los casos ya decididos salieron de la lista y no hay que saltarlos.
  const mas = () => hacer(-1, async () => { const d = await api<Pagina>(`${ruta}&desde=${datos!.casos.length}`); setDatos((a) => a && { ...d, casos: [...a.casos, ...d.casos.filter((x) => !a.casos.some((y) => y.id === x.id))] }); });
  const enBloque = () => hacer(-2, async () => { const r = await api<{ aprobados: number }>("/api/consejero/casos/aprobar-recordatorios", {}); setSeguro(false); setUltimo({ texto: `Aprobaste ${r.aprobados} recordatorios.` }); await cargar(); });
  const atender = (p: Pedido) => hacer(-3, async () => { await api(`/api/consejero/derivaciones/${p.id}/atender`, {}); pedidos.setDatos((l) => l && l.filter((x) => x.id !== p.id)); });
  const espera = pedidos.datos ?? [], porApoyo = Object.entries(resumen?.por_apoyo ?? {}).sort((a, b) => b[1] - a[1]), tope = porApoyo[0]?.[1] || 1, recordatorios = resumen?.recordatorios_por_aprobar ?? 0;
  return <div className="pagina consejero ancho">
    <header className="entrada"><h1>{!resumen ? "Casos por revisar" : faltan === 0 ? "Ya revisaste todos los casos" : faltan === 1 ? "Queda un caso por revisar" : `Tienes ${faltan} casos por revisar`}</h1><p>El sistema propone y tú decides. Primero van quienes pidieron ayuda. Los alumnos de esta prueba no existen.</p></header>
    <div className="mesa">
      <section aria-label="Casos">
        <Pestanas nombre="Estado de los casos" opciones={[["propuesto", "Por revisar", resumen && faltan], ["aprobado", "Aprobados", resumen && cuantos("aprobado")], ["rechazado", "Rechazados", resumen && cuantos("rechazado")]] as const} valor={v} cambiar={(e) => cambiar(e, filtro)}>
          <div className="filtros"><label>Apoyo<select value={filtro} onChange={(e) => cambiar(v, e.target.value)}><option value="todos">Todos</option>{Object.entries(APOYOS).map(([a, t]) => <option key={a} value={a}>{t}</option>)}</select></label>
            {v === "propuesto" && recordatorios > 1 && <button className="boton claro" disabled={!!ocupado} onClick={() => seguro ? enBloque() : setSeguro(true)} onBlur={() => setSeguro(false)}>{seguro ? `Sí, aprobar ${recordatorios}` : `Aprobar los ${recordatorios} recordatorios`}</button>}</div>
          <p className="error" role="alert">{falla}</p>
          <div className="aviso" role="status">{ultimo && <><span>{ultimo.texto}</span>{ultimo.caso && <button className="enlace" disabled={!!ocupado} onClick={() => deshacer(ultimo.caso!)}>Deshacer</button>}</>}</div>
          {!datos || datos.total < 0 ? <Espera error={error} reintentar={cargar} /> : datos.casos.length ? <ul className="casos">{datos.casos.map((c) => <li key={c.id}>
            <div><h2>{c.carrera}, ciclo {c.ciclo}</h2><small>{c.estudiante_id}</small>{DIJO[c.checkin] && <p className="pidio">{DIJO[c.checkin]}</p>}
              {c.medida && <div className="medidas"><p>{c.medida.nombre}</p><Barra nombre="Su costumbre" texto={`${c.medida.costumbre} %`} valor={c.medida.costumbre} /><Barra nombre="Ahora" texto={`${c.medida.ahora} %`} valor={c.medida.ahora} hoy /></div>}
              {c.motivos.filter((m) => !c.medida || !m.startsWith(EN_BARRAS[c.medida.nombre])).map((m) => <p key={m}>{m}</p>)}{c.aclaraciones.map((m) => <p key={m} className="aclara">{m}</p>)}
              <details><summary>{c.apoyo === "ninguno" ? "Por qué no hay un apoyo propuesto" : "Por qué este apoyo"}</summary>{c.explicacion && <p>{c.explicacion}</p>}{c.referencia && <p>Se apoya en: {c.referencia}.</p>}<p>Riesgo estimado de no matricularse: {Math.round(c.riesgo * 100)} %.{c.beneficio_estimado >= 0.01 && ` Con el apoyo bajaría unos ${Math.round(c.beneficio_estimado * 100)} puntos.`}</p>{c.becas_sugeridas.length > 0 && <p>También podría postular a: {c.becas_sugeridas.join(", ")}.</p>}</details>
              {v === "propuesto" ? <label className="apunte">Nota para el registro, opcional<input maxLength={500} value={notas[c.id] ?? ""} onChange={(e) => setNotas({ ...notas, [c.id]: e.target.value })} /></label> : <p className="aclara">{c.decidido_por && `Decidió ${c.decidido_por}.`}{c.nota && ` Nota: ${c.nota}`}</p>}</div>
            <div className="propuesta"><p>Apoyo propuesto</p><b>{APOYOS[c.apoyo] ?? c.apoyo_nombre}</b><p>{soles(c.costo_soles)}</p>{c.con_recordatorio && c.apoyo !== "recordatorio" && <p>Incluye un recordatorio de su trámite</p>}
              {v === "propuesto" ? <><button className="boton" disabled={!!ocupado} onClick={() => decidir(c, "aprobado")}>Aprobar<span className="oculto"> a {c.estudiante_id}</span></button><button className="boton claro" disabled={!!ocupado} onClick={() => decidir(c, "rechazado")}>Rechazar<span className="oculto"> a {c.estudiante_id}</span></button></> : <button className="boton claro" disabled={!!ocupado} onClick={() => decidir(c, "propuesto")}>Volver a revisar<span className="oculto"> a {c.estudiante_id}</span></button>}</div>
          </li>)}</ul> : datos.total > 0 ? null : <p className="vacio">{filtro === "todos" ? VACIO[v] : "No hay casos con este apoyo."}</p>}
          {datos && datos.total > datos.casos.length && <button className="boton claro mas" disabled={!!ocupado} onClick={mas}>Ver más casos, quedan {datos.total - datos.casos.length}</button>}
        </Pestanas>
      </section>
      <aside className="columna">
        <section className="tarjeta hablar"><h2>Piden una respuesta</h2>{!pedidos.datos ? <Espera error={pedidos.error} reintentar={pedidos.cargar} /> : espera.length ? <ul>{(todos ? espera : espera.slice(0, 5)).map((h) => <li key={h.id} className={h.nivel === "crisis" ? "urgente" : ""}><b>{h.estudiante_id ?? "Sin código"}</b><p>{h.nivel === "crisis" ? "Mensaje con señales de crisis. Contactar hoy." : h.nivel === "apoyo" && h.motivo ? `${h.motivo}.` : `${h.nivel_texto}.${h.motivo ? ` ${h.motivo}` : ""}`}</p><button className="boton claro" disabled={!!ocupado} onClick={() => atender(h)}>Ya lo atendí<span className="oculto">: {h.estudiante_id}</span></button></li>)}</ul> : <p>Nadie espera respuesta.</p>}{!todos && espera.length > 5 && <button className="enlace" onClick={() => setTodos(true)}>Ver los {espera.length}</button>}</section>
        {resumen && <section className="tarjeta caja"><h2>Presupuesto</h2><b>{soles(resumen.presupuesto - (resumen.aprobado?.soles ?? 0))}</b><p>disponibles de {soles(resumen.presupuesto)}</p>
          <dl aria-label="Costo por apoyo, sin los rechazados">{porApoyo.map(([a, n]) => <div key={a}><dt>{APOYOS[a] ?? a}</dt><dd>{soles(n)}</dd><dd aria-hidden="true"><i style={{ transform: `scaleX(${n / tope})` }} /></dd></div>)}</dl></section>}
      </aside>
    </div>
  </div>;
}
