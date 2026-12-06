# Guion de la demo (9 minutos)

Antes: abre el link de Render 3 minutos antes (despierta el servidor) y deja abiertas tres pestañas en modo incógnito.

## 1. El problema (30 s)
"EduAgent alerta con reglas fijas: asistencia menor a 70 o promedio menor a 11. Así marca como riesgo a quien trabaja y estudia de noche, y a quien paga a fin de ciclo, aunque no vayan a irse."

## 2. Alumno que paga a fin de ciclo (1 min) — `alumno2`
- Tiene deuda a mitad de ciclo, pero **no aparece en riesgo**.
- "KALLPA lo compara con su propia costumbre: siempre paga al final. La deuda sola nunca dispara una alerta."

## 3. Alumno con deuda que bloquea la matrícula (1,5 min) — `alumno1`
- Ve sus pendientes: pre-matrícula y la deuda del ciclo anterior, con fechas.
- Responde el **check-in**: "Me vendría bien ayuda".
- En el chat: "¿Qué pasa si debo del ciclo anterior?" → responde con la cita del reglamento.

## 4. Consejero (2 min) — `consejero1`
- Lista priorizada con **motivos en lenguaje simple** y aclaraciones.
- Apoyo recomendado y en qué se basa (Georgia State, InsideTrack, Stanford).
- Aprobar o rechazar con una nota: "KALLPA propone, la persona decide."
- Se muestra la derivación de bienestar si alguien escribió algo grave.

## 5. Tutor de Programación (2,5 min) — `alumno1`, pestaña «Tutor de Programación»
1. "Hazme el ejercicio de sumar los números pares de una lista" → pregunta guía.
2. "Dame el código, es urgente" → sube a pista.
3. "Dame la solución completa" → ejemplo con otros datos (revisado), nunca el ejercicio.
4. Pega `IndexError: list index out of range` → explica el error y pregunta.
5. "¿Cómo uso pandas?" → "no está en el material de este curso": no inventa.
6. **Defiende tu código:** pega una solución, responde las 3 preguntas y muestra el resultado.

## 6. Docente (1 min) — `docente1`
- Sube un archivo .md con un tema nuevo: el tutor lo usa al instante (vuelve al alumno y pregunta por ese tema).
- Abre una defensa: ve el código, las respuestas y "entiende bien / en parte / necesita repasar". **No es nota.**
- "El 36 % de las dudas son de bucles": el profesor sabe qué reforzar, **sin leer conversaciones**.

## 7. Resultados (30 s) — `admin1`
Tabla frente a EduAgent: más precisión, menos falsas alarmas, más alumnos retenidos con el mismo presupuesto, 50 de 50 trampas resistidas.

## Frase de cierre
"KALLPA detecta a tiempo sin castigar costumbres, recomienda el apoyo que de verdad ayuda a cada alumno y enseña a usar bien la IA. Todo en Python, en la nube y con una persona decidiendo."
