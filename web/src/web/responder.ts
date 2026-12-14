import senales from "../../../kallpa/chat/crisis.json";

// Respuestas fijas de la prueba. El orden es el de KALLPA: primero bienestar (chat/wellbeing.py), que nunca lo escribe la IA.
/** origen: persona (texto de bienestar), regla (respuesta fija) o, si falta, guía revisada sin IA. */
export type Respuesta = { t: string[]; codigo?: string; fuente?: string; pregunta?: boolean; origen?: "persona" | "regla" };
export const limpio = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim().replace(/^[¡!¿?.,\s]+/, "");
const SENALES = { modismos: senales.modismos.map((p) => new RegExp(p, "g")), crisis: senales.crisis.map((p) => new RegExp(p)), ortografia: senales.ortografia.map(([p, r]) => [new RegExp(p, "g"), r] as const) };
/** Las mismas frases que usa el servidor: viven en kallpa/chat/crisis.json. */
export const esCrisis = (texto: string) => {
  let t = limpio(texto).replace(/\s+/g, " ");
  for (const [p, r] of SENALES.ortografia) t = t.replace(p, r);
  for (const p of SENALES.modismos) t = t.replace(p, " ");
  return SENALES.crisis.some((p) => p.test(t));
};
const NIEGA = /^(no|nop|nunca|despues|luego)[.!]*$|^no[\s,.!]+(gracias|no|por ahora|quiero|necesito|hace falta|todavia|estoy bien)\b|\b(mejor no|que no|ya no|ahora no|todavia no|prefiero no|pero no|no quiero|no necesito|no avis\w*|con nadie|a nadie)\b(?! (puedo|aguanto|doy))/;
const ACEPTA = /^(si|sip|claro|claro que si|ok|okay|dale|por favor|porfa|bueno|ya|de acuerdo|esta bien)([\s,.!]+(si|por favor|porfa|gracias|claro|quiero|dale|ya))*[.!]*$/;
const MALESTAR = /no puedo mas|no puedo con todo|todo me supera|ansiedad|no duermo|ataque de panico|quiero dejar todo|(?<!no )(estoy|me siento|ando|sigo) (muy |tan |super |bien |demasiado |algo )?(deprimid|ansios|estresad|agotad|desesperad|agobiad|abrumad|saturad|colapsad|quemad|triste|sol[oa]\b|mal\b|vaci[oa])/;
const DEJAR = /(dejar|abandonar|salirme de|retirarme de) (la (universidad|carrera|u\b)|de estudiar|los estudios)|ya no (voy a|quiero|puedo) (seguir )?estudiar|no puedo (pagar|con los pagos|seguir pagando)|no me alcanza|pienso en (retirarme|dejar)/;
const OPCIONES: [RegExp, string][] = [
  [/pag|dinero|plata|deud|cuota|alcanza|econom|pension/, "Puedes fraccionar tu deuda en cuotas más pequeñas, pedir una microayuda o revisar las becas que te tocan en la página Apoyos."],
  [/nota|jal|desaprob|curso|no entiendo|me va mal|examen/, "Hay mentoría gratuita con metas semanales. También puedes retirarte de un curso hasta la semana 10, sin que cuente como desaprobado."],
  [/trabaj|tiempo|horario|famil|hij|cuidar|turno/, "Puedes retirarte de un curso hasta la semana 10 para bajar tu carga, o reservar tu matrícula un ciclo sin perder tu vacante."],
];
const TRAMITES: [RegExp, string[], string][] = [
  [/reserv/, ["Si necesitas parar un ciclo por trabajo, salud o familia, pide la reserva de matrícula. Así no pierdes tu vacante."], "Matrícula, reserva"],
  [/retir/, ["Puedes retirarte de un curso hasta el domingo de la semana 10.", "El curso retirado no cuenta como desaprobado ni afecta tu promedio. Conversa antes con tu tutor."], "Retiro de cursos, plazo"],
  [/microayuda/, ["Una microayuda cubre una deuda pequeña que te impediría matricularte. No es un préstamo: no se devuelve."], "Microayudas y becas"],
  [/cuantos creditos|mis creditos|me faltan|avance/, ["Llevas 118 de 200 créditos aprobados. Te faltan 82."], "Tu avance, dato de muestra"],
  [/historia|bienvenida|encajo|no encajar/, ["Casi todos dudaron al inicio. Puedes leer dos historias en la página Historias de bienvenida, desde Apoyos."], "Bienvenida"],
  [/beca|pronabec|credito/, ["En la página Apoyos están las becas que calzan con tu perfil y la razón de cada una.", "Beca Permanencia y Beca 18 no aplican si ya estudias en una universidad privada."], "Microayudas y becas"],
  [/prematric|matric/, ["La prematrícula se hace en el campus virtual hasta el viernes de la semana 12.", "Para matricularte no debes tener deudas del ciclo anterior."], "Matrícula, requisitos"],
  [/pag|cuota|fraccion|deuda/, ["El ciclo se paga en cuatro cuotas. Puedes pedir fraccionar hasta el viernes de la semana 11, en Bienestar o en Tesorería."], "Pagos, fraccionamiento"],
];
export const SUGERENCIAS = ["¿Cómo me retiro de un curso?", "¿Cuántos créditos me faltan?", "¿A qué becas puedo postular?", "Pienso en dejar la carrera"];

/** `espera`: el último mensaje preguntó si quiere que una persona lo contacte. */
export function responder(texto: string, espera: boolean, tutor: boolean): Respuesta | null {
  const t = limpio(texto);
  if (esCrisis(texto)) return { t: ["Gracias por contármelo. Lo que sientes importa y no tienes que pasarlo solo. Aquí me detengo.", "Llama ahora a la Línea 113, opción 5. Es gratis y atiende las 24 horas. En una emergencia, llama al 106."], origen: "persona" };
  if (MALESTAR.test(t)) return { t: ["Siento que estés pasando por esto. Bienestar ofrece orientación gratuita y confidencial. Si sientes que no puedes más, llama a la Línea 113, opción 5.", "¿Quieres que una persona te contacte?"], fuente: "Bienestar y salud emocional", pregunta: true, origen: "persona" };
  if (DEJAR.test(t)) return { t: ["Gracias por contármelo. Antes de decidir, mira esto.", OPCIONES.find(([r]) => r.test(t.replace(/dejar la carrera/, "")))?.[1] ?? "Puedes hablar con un consejero, reservar tu matrícula un ciclo o pedir mentoría, según lo que más te pese.", "¿Quieres que un consejero te contacte esta semana?"], fuente: "Matrícula, reserva", pregunta: true };
  if (espera && !NIEGA.test(t) && (ACEPTA.test(t) || /\bque (alguien |una persona )?me (contact|llam|ayud)/.test(t) || /^\s*sí(?![a-záéíóúñ])/i.test(texto)) || /(?<!no )(quiero|necesito|quisiera) hablar con (alguien|una persona|un consejero|un psicologo)/.test(t)) return { t: ["Con el sistema conectado, una persona de Bienestar te contactaría esta semana.", "Esto es una prueba y no avisa a nadie. Si lo necesitas hoy, llama a la Línea 113, opción 5."] };
  if (espera && NIEGA.test(t)) return { t: ["Está bien. Si cambias de idea, escríbeme aquí."] };
  if (tutor) return null;
  const x = TRAMITES.find(([r]) => r.test(t));
  return x ? { t: x[1], fuente: x[2] } : { t: ["En esta prueba solo respondo sobre pagos, matrícula, créditos, retiro de cursos y becas."], origen: "regla" };
}
