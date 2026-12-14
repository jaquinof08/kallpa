# Ficha del sistema KALLPA

Basada en el Reglamento de la Ley N.° 31814 (Decreto Supremo N.° 115-2025-PCM), vigente desde el 22 de enero de 2026. El reglamento considera de **riesgo alto** a la IA aplicada en educación y exige supervisión humana, transparencia y registros.

## 1. Propósito
- **Para qué sirve:** ayudar a la Universidad Autónoma del Perú a detectar a tiempo a los alumnos que podrían dejar la carrera, recomendar el apoyo adecuado y enseñar Programación con un tutor de IA que no hace la tarea.
- **Para qué NO sirve:** sancionar, cobrar, negar matrícula, calificar ni tomar decisiones automáticas sobre personas.

## 2. Clasificación de riesgo
Riesgo alto (sector educación). Controles aplicados:

| Exigencia | Cómo la cumple KALLPA |
|---|---|
| Supervisión humana | Toda propuesta queda "propuesta" hasta que un consejero la aprueba o rechaza; puede dejar una nota. |
| Transparencia | Cada alerta muestra sus **motivos en lenguaje simple** y las aclaraciones (por ejemplo, "su deuda es normal para su costumbre de pago"). El tutor cita sus fuentes. |
| Registros | Auditoría de inicios de sesión, decisiones, check-ins y derivaciones. Registro de modelos con huella SHA-256. |
| Equidad | Se mide la tasa de falsas alarmas por turno (mañana/noche) y por primera generación universitaria. El modelo no usa turno, trabajo ni primera generación como variables. |
| Protección de datos (Ley 29733) | IDs seudónimos; no se guardan nombres, DNI ni conversaciones; DNI, correos, celulares y el nombre con que el alumno se presenta se enmascaran antes de enviar texto a la IA externa. |
| Derecho a ser escuchado | Antes de escalar una alerta, el sistema pregunta al propio alumno cómo va (check-in). |

## 3. Datos
- **Demo:** datos simulados (12 000 alumnos históricos y 1 500 activos), sin personas reales.
- **Si hubiera datos oficiales:** convenio con la universidad, seudonimización con `KALLPA_PSEUDO_KEY`, mínimo necesario (asistencia, uso del aula virtual, entregas, notas parciales, costumbre de pago) y retención limitada al ciclo.

## 4. Modelos
| Modelo | Tipo | Qué estima |
|---|---|---|
| Riesgo | HistGradientBoosting calibrado (isotónico) | Probabilidad de no matricularse el siguiente ciclo, si no se hace nada |
| Uplift | T-learner (un modelo por apoyo) | Cuánto baja el riesgo con cada apoyo para cada alumno |
| Reparto | Relajación de Lagrange con presupuesto y cupos | Qué apoyo proponer a quién con el presupuesto disponible |
| Tutor | Groq `openai/gpt-oss-120b` → Ollama `qwen3.5:2b` → respuestas fijas de la guía | Pistas y explicaciones con el material del curso; nunca soluciones (el código que escribe la IA se borra en Python) |
| Defiende tu código | Análisis sintáctico con `ast` (sin ejecutar) + preguntas y comentarios de la IA con respaldo por reglas | Cuánto entiende el alumno su propio código. Informa al docente; **no es nota ni bloquea la entrega** |

## 5. Limitaciones conocidas
- Con datos simulados, las métricas muestran el mecanismo, no el efecto real.
- El uplift necesita datos de un piloto con asignación aleatoria; sin él, las recomendaciones de apoyo no deben usarse.
- El detector de crisis usa frases; puede no reconocer formas indirectas de expresarse. Por eso no reemplaza a Bienestar.
- «Defiende tu código» estima comprensión con heurísticas o con la IA: puede equivocarse, por eso solo orienta al docente y nunca califica.
- El filtro del tutor quita el código que escribe la IA, pero un alumno podría pedir la solución línea por línea en muchas conversaciones. El tablero del docente ayuda a detectarlo.

## 6. Responsables
Equipo del proyecto (curso de IA y Machine Learning). En un despliegue real: Bienestar Universitario como responsable del uso y la Oficina de TI como responsable técnico.
