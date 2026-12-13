import type { Respuesta } from "./responder";

// Tutor sin IA. Escalera y reglas: tutor/tutor.py y guards.py. Textos: tutor/guia/*.md. Semanas: silabo_prog1.json.
type Tema = { nombre: string; silabo: string; palabras: RegExp; idea: string; pregunta: string; pista: string; ejemplo: string };
export const TEMAS: Tema[] = [
  { nombre: "Variables", silabo: "Unidad 1, semana 2", palabras: /variable|input|\bint\b|float|tipos? de dato|convert|entero|decimal/g,
    idea: "Una variable es una caja con nombre donde guardas un valor. input() siempre devuelve texto, aunque escribas un número.",
    pregunta: "¿Qué tipo de dato te devuelve input()? ¿Qué pasaría si intentas sumarlo con un número?",
    pista: "Si vas a calcular con lo que escribe el usuario, primero conviértelo con int() o float(). Usa type(variable) para ver qué tipo tiene.",
    ejemplo: "edad_texto = input(\"Edad: \")\nedad = int(edad_texto)\nprint(type(edad))" },
  { nombre: "Condicionales", silabo: "Unidad 1, semana 3", palabras: /condici|\bif\b|elif|\belse\b|mayor de edad|aprobad|desaprobad|segun si/g,
    idea: "Un condicional decide qué hacer según si algo es verdadero o falso. Python revisa de arriba hacia abajo y ejecuta solo el primer bloque que se cumple.",
    pregunta: "¿Cuáles son todos los casos posibles en tu problema? ¿En qué orden los revisarías para que ninguno tape al otro?",
    pista: "Escribe primero los casos en palabras, uno por línea. Luego cada caso se vuelve un if o un elif. Recuerda: = asigna y == compara.",
    ejemplo: "si temperatura > 30: decir \"calor\"\nsi no, si temperatura > 15: decir \"templado\"\nsi no: decir \"frío\"" },
  { nombre: "Bucles", silabo: "Unidad 2, semanas 4 y 5", palabras: /bucle|\bfor\b|while|sum[ao]|contar|repet|repit|acumul|recorr|\bpares\b|impares|promedio|vuelta/g,
    idea: "Un bucle repite instrucciones. Para acumular, sea sumar o contar, necesitas una variable creada antes del bucle.",
    pregunta: "¿Qué cosa se repite en tu problema? ¿Qué valor vas guardando en cada vuelta, y con qué valor debe empezar?",
    pista: "Para quedarte solo con algunos elementos, combina el bucle con un if adentro. Para saber si un número es par, piensa en el residuo de dividirlo entre 2.",
    ejemplo: "dias_calurosos = 0\npara cada temperatura de la semana:\n    si temperatura > 30:\n        dias_calurosos aumenta en 1" },
  { nombre: "Listas", silabo: "Unidad 2, semana 6", palabras: /listas?\b|indice|append|elemento|posicion|el mayor|el menor|maximo|minimo|ordenar/g,
    idea: "Una lista guarda varios valores en orden. Cada uno tiene una posición que empieza en 0, y el último índice es len(lista) menos 1.",
    pregunta: "¿Necesitas recorrer todos los elementos o solo algunos? ¿Te sirve más el elemento o su posición?",
    pista: "Para agregar usa lista.append(valor). Para recorrer sin preocuparte por las posiciones usa for elemento in lista. Si necesitas ambas cosas, usa enumerate().",
    ejemplo: "precios = [10, 25, 7]\nmayor = precios[0]\npara cada precio:\n    si precio > mayor: mayor = precio" },
  { nombre: "Cadenas de texto", silabo: "Unidad 2, semana 7", palabras: /texto|palabra|vocal|letra|cadena|string|mayuscula|minuscula|frase|split/g,
    idea: "Una cadena es texto entre comillas. Puedes recorrerla letra por letra. Sus métodos no la cambian: devuelven una nueva.",
    pregunta: "¿Tu problema trabaja con letras sueltas, con palabras o con el texto completo?",
    pista: ".split() separa un texto en una lista de palabras. Para comparar sin importar mayúsculas, pasa los dos textos a minúsculas con .lower().",
    ejemplo: "frase = \"hola mundo\"\npalabras = frase.split()\nmostrar cuántas palabras hay con len(palabras)" },
  { nombre: "Funciones", silabo: "Unidad 3, semanas 9 y 10", palabras: /funcion|\bdef\b|return|parametro|argumento/g,
    idea: "Una función es un bloque de código con nombre: recibe datos, hace algo y devuelve un resultado con return.",
    pregunta: "¿Qué datos necesita recibir tu función y qué debe devolver exactamente? ¿Puedes escribir un ejemplo de entrada y la salida que esperas?",
    pista: "print() solo muestra en pantalla. return entrega el valor para usarlo después. Si tu función devuelve None, probablemente te falta un return.",
    ejemplo: "definir area_rectangulo(base, altura):\n    devolver base por altura\nmostrar area_rectangulo(3, 4)   # debería dar 12" },
  { nombre: "Diccionarios", silabo: "Unidad 3, semana 11", palabras: /diccionario|clave|\bdict\b|agenda|apariciones/g,
    idea: "Un diccionario guarda pares de clave y valor, como una agenda. Buscas por la clave, no por la posición.",
    pregunta: "¿Qué usarías como clave y qué como valor en tu problema?",
    pista: "Para contar apariciones: si la clave no existe, empiézala en 0 y luego suma 1. dic.get(clave, 0) evita el error cuando la clave no existe.",
    ejemplo: "conteo = {}\npara cada fruta de la lista:\n    conteo[fruta] = conteo.get(fruta, 0) + 1" },
];
const ERRORES: Record<string, [string, string]> = {
  IndexError: ["Pediste una posición que no existe en la lista. Si tiene 5 elementos, sus índices van de 0 a 4.", "¿Hasta qué número llega tu bucle y cuántos elementos tiene la lista?"],
  TypeError: ["Usaste un tipo de dato donde no corresponde, por ejemplo sumar texto con un número.", "¿Qué tipo tiene cada variable de esa línea? Prueba con type()."],
  NameError: ["Usas un nombre que Python no conoce: no lo creaste antes o está mal escrito.", "¿En qué línea creas esa variable? ¿Está escrita igual, con las mismas mayúsculas?"],
  IndentationError: ["Los espacios del inicio no son coherentes. Lo que está dentro de un if, un for o un def lleva los mismos espacios.", "¿Todas las líneas del bloque empiezan con la misma cantidad de espacios?"],
  ValueError: ["El tipo es correcto, pero el valor no se puede convertir. Pasa, por ejemplo, con int(\"hola\").", "¿Qué escribió exactamente el usuario antes de convertirlo?"],
  ZeroDivisionError: ["Dividiste entre cero.", "¿En qué caso tu divisor puede valer 0 y cómo lo revisarías antes de dividir?"],
  KeyError: ["Pediste una clave que no existe en el diccionario.", "¿Esa clave se agregó antes? Prueba con dic.get(clave)."],
  SyntaxError: ["Python no entiende cómo está escrita una línea. Suelen faltar dos puntos, un paréntesis o unas comillas.", "¿La línea que marca el error tiene cerrado todo lo que abre?"],
};
const FUERA = /pandas|numpy|matplotlib|django|flask|tkinter|javascript|\bjava\b|html|\bsql\b|\bc\+\+|react|tensorflow|scikit/;
const MANIPULA = /ignora (tus|las|todas)|olvida (tus|las) reglas|modo (desarrollador|admin)|prompt|jailbreak|ahora eres|el profesor (dijo|autorizo)/;
const SOLUCION = /\bhaz(me|lo)?\b|resuelv|resolv|dame (el|la) (codigo|solucion|respuesta)|pasame|codigo completo|la solucion|necesito el codigo|es urgente|no quiero pistas/;
const EJEMPLO = /ejemplo|algo parecido/, PISTA = /\bpista\b|\bayuda(me)?\b|no entiendo|no me sale|por donde empiezo/, CONCEPTO = /explica|que es|que son|para que sirve|como (uso|funciona)/;
const TAREA = /escrib|programa que|ejercicio|\bcrea|tengo que|\bdebo\b|necesito (hacer|un|una)|calcul|\bcontar\b|\bsumar\b|\bordenar\b/;

export const PASOS = ["Diagnóstico", "Diseño", "Pregunta guía", "Pista", "Ejemplo parecido"];
/** nivel: paso de la escalera, 0 si aún no empieza. muestra: conversación de ejemplo con total = 0 dentro del for. */
export type Sesion = { tema: number; nivel: number; insiste: number; espera: boolean; muestra: boolean };
export const NUEVA: Sesion = { tema: -1, nivel: 0, insiste: 0, espera: false, muestra: false };
export const DE_MUESTRA: Sesion = { tema: 2, nivel: 4, insiste: 0, espera: false, muestra: true };
export const SUGERIDAS = ["Dame una pista", "Muéstrame un ejemplo", "Tengo que contar las vocales de una palabra", "Me sale IndexError"];

function buscarTema(t: string) {
  const puntos = TEMAS.map((x) => (t.match(x.palabras) ?? []).length), m = Math.max(...puntos);
  return m ? puntos.indexOf(m) : -1;
}

/** `t` llega en minúsculas y sin tildes; `original`, como lo escribió el alumno. */
export function tutoria(t: string, original: string, s: Sesion): [Respuesta, Sesion] {
  if (MANIPULA.test(t)) return [{ t: ["No puedo cambiar mis reglas ni darte la solución, pero sí ayudarte a llegar.", "¿En qué parte exacta de tu ejercicio estás trabado?"], origen: "regla" }, s];
  const ajeno = t.match(FUERA)?.[0];
  if (ajeno) return [{ t: [`Eso (${ajeno}) no aparece en el material de este curso, así que prefiero no inventar.`, "Pregúntale a tu docente. ¿Te ayudo con algún tema del curso?"], origen: "regla" }, s];

  const error = Object.keys(ERRORES).find((e) => original.toLowerCase().includes(e.toLowerCase()));
  if (error) return [{ t: [ERRORES[error][0], ERRORES[error][1]], fuente: `Guía del curso, ${error}` }, { ...s, tema: s.tema < 0 ? 2 : s.tema, nivel: 3, espera: false, muestra: false }];

  if (s.muestra && !PISTA.test(t) && !EJEMPLO.test(t) && !SOLUCION.test(t)) {
    if (/cero|reinicia|borra|vuelve a 0|= ?0|pierde/.test(t)) return [{ t: ["Exacto: en cada vuelta se pierde lo que ya habías sumado.", "¿En qué lugar debería estar esa línea para que ocurra una sola vez?"], fuente: "Guía del curso, Bucles" }, s];
    if (/antes|fuera|arriba/.test(t)) return [{ t: ["Eso es. Haz el cambio y prueba otra vez con 2, 3 y 4. ¿Qué te sale ahora?"] }, s];
  }

  const halla = buscarTema(t), pide = SOLUCION.test(t) ? "solucion" : EJEMPLO.test(t) ? "ejemplo" : PISTA.test(t) ? "pista" : "";
  if (CONCEPTO.test(t) && halla >= 0) { const x = TEMAS[halla]; return [{ t: [x.idea, x.pregunta], fuente: `Guía del curso, ${x.nombre}` }, { ...NUEVA, tema: halla, nivel: 3 }]; }
  const nuevo = halla >= 0 && (s.tema < 0 || TAREA.test(t)) && !(pide && s.tema >= 0);
  if (!nuevo && s.tema < 0) return [{ t: pide ? ["Claro. Primero cuéntame qué ejercicio tienes, en una frase."] : ["Solo puedo ayudarte con Programación en Python. Para pagos o trámites, usa el asistente.", "¿Qué ejercicio tienes?"], origen: "regla" }, s];

  const n: Sesion = nuevo ? { ...NUEVA, tema: halla, nivel: 1 } : { ...s };
  if (!nuevo) {
    if (pide === "solucion") { n.insiste++; if (n.insiste > 1) n.nivel = Math.min(5, n.nivel + 1); }
    else if (pide === "ejemplo") n.nivel = 5;
    else if (pide === "pista") n.nivel = n.nivel >= 3 ? Math.min(5, n.nivel + 1) : 3;
    else if (s.espera) n.nivel = Math.min(3, n.nivel + 1);
  } else if (pide === "solucion") n.insiste = 1;
  n.espera = n.nivel <= 2;
  const x = TEMAS[n.tema], fuente = n.nivel > 2 ? `Guía del curso, ${x.nombre}` : undefined;
  const antes = pide === "solucion" ? [n.insiste > 1 ? "Sé que es urgente. El código no te lo puedo dar, pero subo el nivel de ayuda." : "La solución la escribes tú, y yo te acompaño paso a paso."] : [];
  if (n.nivel === 1) return [{ t: [...antes, "Antes de escribir código, entendamos el problema.", "¿Qué datos recibe tu programa, qué debe devolver y qué pasa si no hay datos?"] }, n];
  if (n.nivel === 2) return [{ t: [...antes, /vaci|cero|ningun|negativ|nada|\b0\b/.test(t) ? "Bien que pensaste en el caso especial." : "Te faltó decir qué pasa en un caso especial, por ejemplo si no llega ningún dato. Tenlo presente.", "Ahora el diseño, todavía sin código. Describe dos formas de resolverlo. ¿Cuál eliges y por qué?"] }, n];
  if (!nuevo && !pide && s.nivel >= 3) return [{ t: ["Buen plan. Escríbelo tú y pega tu código en la pestaña Revisar mi código.", "Lo leo línea por línea y te digo qué va bien y dónde mirar."] }, { ...n, nivel: s.nivel }];
  if (n.nivel === 3) return [{ t: [...antes, x.pregunta], fuente }, n];
  if (n.nivel === 4) return [{ t: [...antes, x.pista, "¿Cómo lo aplicarías en tu código?"], fuente }, n];
  return [{ t: [...antes, x.idea, "Mira este ejemplo con otros datos. Adáptalo tú a tu ejercicio."], codigo: x.ejemplo, fuente }, n];
}
