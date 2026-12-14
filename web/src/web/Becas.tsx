import { ArrowSquareOut } from "@phosphor-icons/react";
import { usePide } from "./api";
import { Espera } from "./piezas";

type Beca = { id: string; nombre: string; origen: string; cubre: string; razon: string; url: string | null };
type Becario = { puedes: Beca[]; despues: Beca[]; no_aplica: Beca[]; verificado: string };
const GRUPOS = [["puedes", "Puedes postular ahora"], ["despues", "Más adelante"], ["no_aplica", "No son para tu caso"]] as const;

/** Las reglas las aplica el servidor (chat/becas.py) con los datos del alumno. */
export function Becas() {
  const { datos, error, cargar } = usePide<Becario>("/api/alumno/becas");
  return <section className="becas"><h2>Becas según tu perfil</h2><p>Revisamos los requisitos por ti, para que no pierdas tiempo en las que no te tocan.</p>
    {!datos ? <Espera error={error} reintentar={cargar} /> : <>{GRUPOS.map(([g, titulo], i) => datos[g].length > 0 && <details key={g} open={i === 0}><summary>{titulo}<i>{datos[g].length}</i></summary><ul>{datos[g].map((b) => <li key={b.id}><h3>{b.nombre}</h3><div>{b.cubre && g !== "no_aplica" && <p>{b.cubre}</p>}<p className="razon">{b.razon}</p>{b.url && <a className="enlace" href={b.url} target="_blank" rel="noopener noreferrer">Ver la página oficial<ArrowSquareOut size={16} /></a>}</div></li>)}</ul></details>)}
      <p className="nota-prueba">Las becas internas son de ejemplo. Las de Pronabec se revisaron el {datos.verificado} y cambian cada año: confirma fechas y requisitos en su página oficial.</p></>}</section>;
}
