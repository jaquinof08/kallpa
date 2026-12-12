# Guion de la demo (9 minutos)

Antes: abre el link 3 minutos antes (o activa el flujo «Mantener despierta la demo» en GitHub con la variable `KALLPA_URL`) y deja abiertas pestañas en modo incógnito. Funciona también en el celular: el menú pasa abajo.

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

## 5. Tutor de Programación (2,5 min) — `alumno1`, menú «Tutor de Programación»
Muestra la **escalera de 5 pasos** arriba (estilo CS50 Duck): se ilumina el paso en el que vas.
1. Botón «Sumar los pares de una lista» → **Paso 1 · Diagnóstico**: pregunta qué entra, qué sale y el caso especial.
2. Responde "Recibe una lista y devuelve la suma; si está vacía, 0" → **Paso 2 · Diseño**: comenta tu respuesta y pide comparar dos caminos.
3. "Recorro una vez acumulando" → **Paso 3 · Pregunta guía**. "Dame una pista" → **Paso 4**. "Dame un ejemplo" → **Paso 5**, con otros datos.
4. Pega en el editor un código que reinicia `total` dentro del `for` y aprieta **Revisar mi código**: «aquí sí, por aquí no» línea por línea; al hacer clic en el hallazgo se marca la línea.
5. Señala la **Memoria del curso** (tema, semana del sílabo y fuentes). "¿Cómo uso pandas?" → no está en el material: no inventa.
6. **Defiende tu código:** preguntas de *tu decisión*, *caso borde* y *rendimiento*. Si el caso borde queda flojo, sale "Casi"; bien explicado, "Ejercicio terminado".

## 6. Docente (1 min) — `docente1`
- Sube un archivo .md con un tema nuevo: el tutor lo usa al instante (vuelve al alumno y pregunta por ese tema).
- Abre una defensa: ve el código, las respuestas y "entiende bien / en parte / necesita repasar". **No es nota.**
- "El 36 % de las dudas son de bucles": el profesor sabe qué reforzar, **sin leer conversaciones**.

## 7. Resultados (30 s) — `admin1`
Tabla frente a EduAgent: más precisión, menos falsas alarmas, más alumnos retenidos con el mismo presupuesto, 50 de 50 trampas resistidas.
Si preguntan por la infraestructura: **Estado del sistema** muestra la base de datos, la IA (mediana y p90 de respuesta) y la versión desplegada.

## Frase de cierre
"KALLPA detecta a tiempo sin castigar costumbres, recomienda el apoyo que de verdad ayuda a cada alumno y enseña a usar bien la IA. Todo en Python, en la nube y con una persona decidiendo."
