// Versión corta de tutor/review.py y tutor/defense.py de KALLPA. Lee el texto del código; nunca lo ejecuta.
export type Hallazgo = { linea: number; bien: boolean; pregunta: string; texto: string };
type Linea = { n: number; s: string; t: string };
const INICIAL = /^([A-Za-z_]\w*)\s*=\s*(0|0\.0|1|""|''|\[\]|\{\}|None|True|False|set\(\))$/;
const lineas = (c: string): Linea[] => c.split("\n").map((x, i) => ({ n: i + 1, s: x.replace(/#.*$/, "").trim(), t: x })).filter((l) => l.s);
const sangria = (l: Linea) => l.t.replace(/\t/g, "    ").search(/\S/);
const dentro = (ls: Linea[], i: number) => { const r: Linea[] = []; for (let j = i + 1; j < ls.length && sangria(ls[j]) > sangria(ls[i]); j++) r.push(ls[j]); return r; };
const esBucle = (l: Linea) => /^(for|while)\b/.test(l.s);
const suma = (l: Linea) => /^([A-Za-z_]\w*)\s*[+\-*]=/.exec(l.s)?.[1] ?? /^([A-Za-z_]\w*)\.(append|add|extend)\(/.exec(l.s)?.[1];

export function revisar(codigo: string): Hallazgo[] {
  const ls = lineas(codigo), r: Hallazgo[] = [];
  const mal = (linea: number, pregunta: string, texto: string) => { if (!r.some((x) => x.linea === linea && !x.bien)) r.push({ linea, bien: false, pregunta, texto }); };
  const ok = (linea: number, texto: string) => r.push({ linea, bien: true, pregunta: "", texto });
  ls.forEach((l, i) => {
    if (/^(def|for|while|if|elif|else|class)\b/.test(l.s) && !/:/.test(l.s)) mal(l.n, `Mira cómo termina la línea ${l.n}. ¿Qué signo espera Python ahí?`, `A la línea ${l.n} le falta el signo que abre el bloque. Sin él, Python no puede leer tu programa.`);
    const f = /^def\s+(\w+)\((.*)\)/.exec(l.s);
    if (f) {
      const cuerpo = dentro(ls, i), p = cuerpo.find((x) => /^print\(/.test(x.s));
      if (f[2].trim()) ok(l.n, `Tu función ${f[1]} recibe los datos como parámetro, así sirve para cualquier dato que le pases.`);
      if (p && !cuerpo.some((x) => /^return\b/.test(x.s))) mal(p.n, `Mira la línea ${p.n}. ¿Quien llame a ${f[1]} podrá usar ese resultado después?`, `En la línea ${p.n} muestras el resultado, pero la función no lo devuelve. Mostrar no es lo mismo que devolver.`);
    }
    if (esBucle(l)) {
      const cuerpo = dentro(ls, i), acumula = new Set(cuerpo.map(suma).filter(Boolean) as string[]), base = cuerpo[0] ? sangria(cuerpo[0]) : 0, antes = r.filter((x) => !x.bien).length;
      const lista = /^for\s+.+\s+in\s+([A-Za-z_]\w*)\s*:/.exec(l.s)?.[1];
      if (/range\(len\(\w+\)\s*\+/.test(l.s)) mal(l.n, `Mira la línea ${l.n}. ¿Cuál es la última posición válida de la lista?`, `En la línea ${l.n} el rango llega una posición más allá del final de la lista.`);
      for (const x of cuerpo) {
        const v = INICIAL.exec(x.s)?.[1];
        if (v && acumula.has(v)) mal(x.n, `Mira la línea ${x.n}. ¿Cuántas veces se ejecuta?`, `La línea ${x.n} vuelve a poner ${v} en su valor inicial en cada vuelta, así se pierde lo que ibas acumulando.`);
        if (/^return\b/.test(x.s) && sangria(x) === base) mal(x.n, `Mira la línea ${x.n}. ¿Cuántas vueltas da tu bucle antes de llegar ahí?`, `El return de la línea ${x.n} está dentro del bucle: la función termina en la primera vuelta.`);
        if (lista && new RegExp(`^${lista}\\.(remove|append|insert|pop)\\(`).test(x.s)) mal(x.n, `Mira la línea ${x.n}. ¿Qué le pasa a la lista que estás recorriendo?`, `En la línea ${x.n} cambias la misma lista que el bucle recorre, y eso hace que se salte o repita elementos.`);
      }
      for (const v of acumula) {
        const previo = ls.slice(0, i).find((x) => INICIAL.exec(x.s)?.[1] === v);
        if (previo) ok(previo.n, `Le das a ${v} su valor inicial antes del bucle: así no se pierde lo acumulado.`);
        else if (!ls.slice(0, i).some((x) => new RegExp(`^${v}\\s*=|[(,]\\s*${v}\\b`).test(x.s)) && !cuerpo.some((x) => INICIAL.exec(x.s)?.[1] === v)) {
          const u = cuerpo.find((x) => suma(x) === v)!;
          mal(u.n, `Mira la línea ${u.n}. ¿Cuánto vale ${v} la primera vez que llegas ahí?`, `En la línea ${u.n} usas ${v}, pero nunca le diste un valor inicial.`);
        }
      }
      if (acumula.size && r.filter((x) => !x.bien).length === antes) ok(l.n, `El bucle recorre los datos y va acumulando en ${[...acumula][0]}: esa es la idea correcta.`);
    }
    if (/%\s*2\b/.test(l.s)) ok(l.n, "Usas % 2 para saber si un número es par o impar: bien.");
  });
  return r.sort((a, b) => a.linea - b.linea || Number(a.bien) - Number(b.bien)).slice(0, 6);
}

export const TIPOS = ["Tu decisión", "Caso borde", "Rendimiento"];
export function preguntas(codigo: string): string[] {
  const ls = lineas(codigo), bucle = ls.findIndex(esBucle), f = ls.map((l) => /^def\s+(\w+)\(\s*(\w+)/.exec(l.s)).find(Boolean), cond = ls.map((l) => /^(?:el)?if\s+(.+?):/.exec(l.s)?.[1]).find(Boolean);
  const ini = ls.map((l) => INICIAL.exec(l.s)).find((m) => m && ls.some((l) => suma(l) === m[1])), div = ls.find((l) => /\/\s*len\(/.test(l.s)), anidado = bucle >= 0 ? dentro(ls, bucle).find(esBucle) : undefined;
  return [
    ini ? `¿Por qué ${ini[1]} empieza en ${ini[2]} y qué pasaría si empezara con otro valor?` : bucle >= 0 ? `¿Qué hace tu código en cada vuelta del bucle de la línea ${ls[bucle].n} y por qué recorres eso?` : cond ? `¿Qué casos cubre la condición ${cond} y qué pasa con los que no la cumplen?` : "Si tuvieras que explicarle tu código a un compañero en tres pasos, ¿cuáles serían?",
    div ? `En la línea ${div.n} divides entre la cantidad de datos. ¿Qué pasa si llegan cero datos?` : f ? `¿Qué devuelve ${f[1]} si ${f[2]} llega vacío? ¿Y con un solo elemento, o con números negativos?` : cond ? `¿Qué pasa justo en el límite de ${cond}?` : "¿Qué pasa si el programa no recibe ningún dato? ¿Y si recibe uno solo?",
    anidado ? `Tienes un bucle dentro de otro, en las líneas ${ls[bucle].n} y ${anidado.n}. Con 1 millón de datos, ¿cuántas vueltas daría?` : bucle >= 0 ? "¿Cuántas veces recorre tu código los datos? Con 1 millón de elementos, ¿tardaría mucho más? ¿Por qué?" : "¿Cómo cambiaría el tiempo de tu programa si los datos fueran 1000 veces más grandes?",
  ];
}

export type Nivel = "alta" | "media" | "baja";
export const NIVEL: Record<Nivel, string> = { alta: "Entiende bien", media: "Entiende en parte", baja: "Necesita repasar" };
const BORDE = /vaci|cero|\b0\b|negativ|un solo|uno solo|ningun|none|limite|exacto|error|excepcion/, RITMO = /vuelta|una vez|dos veces|recorr|millon|lento|rapid|tiempo|cuadr|veces|diccionario|conjunto/;
export function evaluar(codigo: string, respuestas: string[]) {
  const nombres = new Set(codigo.toLowerCase().match(/[a-z_]\w{2,}/g) ?? []);
  const notas = respuestas.map((a, i): { nivel: Nivel; texto: string } => {
    const t = a.trim(), b = t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""), concreto = i === 1 ? BORDE.test(b) : i === 2 ? RITMO.test(b) : false;
    const nombra = (b.match(/[a-z_]\w*/g) ?? []).some((w) => nombres.has(w)), razones = (b.match(/\b(porque|para|ya que|si|cuando|entonces|asi)\b/g) ?? []).length;
    if (i > 0 && t.length >= 20 && !concreto) return { nivel: "media", texto: i === 1 ? "Nombra un caso concreto: vacío, un elemento, negativos." : "Di cuántas veces recorres los datos y qué pasaría con muchos más." };
    if (t.length >= 60 && (nombra || razones >= 2 || concreto)) return { nivel: "alta", texto: "Lo explicas con tus palabras y lo conectas con tu código." };
    if (t.length >= 20) return { nivel: "media", texto: "Vas bien. Intenta explicar el porqué y nombrar las variables o pasos de tu código." };
    return { nivel: "baja", texto: "Tu respuesta es muy breve. Revisa esa parte de tu código y explica qué hace." };
  });
  const puntos = notas.reduce((s, n) => s + { alta: 2, media: 1, baja: 0 }[n.nivel], 0);
  const listo = puntos >= 5 && notas[1].nivel === "alta" && notas.every((n) => n.nivel !== "baja");
  return { notas, estado: listo ? "listo" as const : puntos >= 3 ? "casi" as const : "repasar" as const };
}

// El código pasa del tutor a la defensa y se borra al cerrar la pestaña.
const CLAVE = "codigo-prueba";
export const EJEMPLO = "def sumar_pares(lista):\n    for n in lista:\n        total = 0\n        if n % 2 == 0:\n            total += n\n    return total\n";
export const leerCodigo = () => sessionStorage.getItem(CLAVE) ?? EJEMPLO;
export const guardarCodigo = (c: string) => sessionStorage.setItem(CLAVE, c);
