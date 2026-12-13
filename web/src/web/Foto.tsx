/** Foto que llena su recuadro. `pos` elige qué parte se ve: [0, 0] arriba a la izquierda, [1, 1] abajo a la derecha. */
export function Foto({ foto, pos = [0.5, 0.5], alt = "" }: { foto: string; pos?: [number, number]; alt?: string }) {
  return <img className="llena" src={`${import.meta.env.BASE_URL}img/${foto}.webp`} alt={alt} loading="lazy" style={{ objectPosition: `${pos[0] * 100}% ${pos[1] * 100}%` }} />;
}
