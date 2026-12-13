// Datos de muestra. Plazos: docs_uni/pagos.md y matricula.md. Temas: tutor/silabo_prog1.json.
export const HOY = 8;
export type Semana = { n: number; corto: string; titulo: string; texto: string; plazo?: boolean; accion?: string };
export const SEMANAS: Semana[] = [
  { n: 1, corto: "Inicio", titulo: "Empezó el ciclo", texto: "Primera semana de clases." },
  { n: 2, corto: "Variables", titulo: "Variables y tipos de datos", texto: "Programación 1, unidad 1." },
  { n: 3, corto: "Primera cuota", titulo: "Venció la primera cuota", texto: "En clase viste condicionales: if, elif y else.", plazo: true },
  { n: 4, corto: "Bucles", titulo: "Bucles con for y while", texto: "Programación 1, unidad 2." },
  { n: 5, corto: "Bucles", titulo: "Más sobre bucles", texto: "Programación 1, unidad 2." },
  { n: 6, corto: "Listas", titulo: "Listas", texto: "Programación 1, unidad 2. De aquí sale el ejercicio que tienes abierto." },
  { n: 7, corto: "Segunda cuota", titulo: "Venció la segunda cuota", texto: "En clase viste cadenas de texto.", plazo: true },
  { n: 8, corto: "Hoy", titulo: "Sumar los pares de una lista", texto: "Lo dejaste en la pista. ¿Qué le pasa a total en cada vuelta?", accion: "Seguir con la pista" },
  { n: 9, corto: "Funciones", titulo: "Funciones", texto: "Programación 1, unidad 3. Conviene llegar con listas y bucles claros." },
  { n: 10, corto: "Retiro", titulo: "Último día para retirarte de un curso", texto: "Hasta el domingo. El curso no cuenta como desaprobado ni afecta tu promedio. En clase siguen las funciones.", plazo: true, accion: "Ver cómo se pide" },
  { n: 11, corto: "Fraccionar pagos", titulo: "Último día para fraccionar tus pagos", texto: "Hasta el viernes, en Bienestar o en Tesorería. No necesitas explicar detalles personales. Esta semana también vence la tercera cuota.", plazo: true, accion: "Ver cómo se pide" },
  { n: 12, corto: "Prematrícula", titulo: "Cierra la prematrícula", texto: "Hasta el viernes, en el campus virtual. Si no la haces, igual puedes matricularte después, pero con menos horarios.", plazo: true, accion: "Ver qué necesito" },
  { n: 13, corto: "", titulo: "Sin plazos esta semana", texto: "Buen momento para ponerte al día con el tutor." },
  { n: 14, corto: "", titulo: "Sin plazos esta semana", texto: "Buen momento para defender tu código antes de entregarlo." },
  { n: 15, corto: "Última cuota", titulo: "Vence la última cuota", texto: "Puedes pagar todo al final del ciclo. Si queda una deuda, no podrás matricularte en el siguiente.", plazo: true, accion: "Ver opciones" },
  { n: 16, corto: "Cierre", titulo: "Termina el ciclo", texto: "Última semana de clases." },
];
// Textos de /api/alumno/checkin
export const CHECKIN = [
  { id: "bien", boton: "Voy bien", respuesta: "¡Qué bueno! Si algo cambia, aquí estamos." },
  { id: "ayuda", boton: "Me vendría bien ayuda", respuesta: "Gracias por contarnos. Una persona de Bienestar revisará tu caso esta semana." },
  { id: "hablar", boton: "Quiero hablar con alguien", respuesta: "Listo, avisamos a Bienestar: una persona te contactará esta semana." },
] as const;
// Clases y entregas cumplidas por semana en la muestra. La costumbre de este alumno es 6.
export const COSTUMBRE = 6;
export const NUDOS = [6, 6, 5, 6, 6, 5, 4, 2];
