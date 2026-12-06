# Diccionarios
## Idea clave
Un diccionario guarda pares clave: valor, como una agenda: {"Ana": 15, "Luis": 12}. Buscas por la clave, no por posición. Es ideal para contar cosas o guardar datos de una persona.
## Pregunta guía
¿Qué usarías como clave y qué como valor en tu problema?
## Pista
Para contar apariciones: si la clave no existe, empiézala en 0 y luego suma 1. dic.get(clave, 0) evita el error cuando la clave no existe. Recorre con "for clave, valor in dic.items()".
## Ejemplo parecido
conteo = {}
para cada fruta en la lista: conteo[fruta] = conteo.get(fruta, 0) + 1
## Errores comunes
Pedir una clave que no existe (KeyError) o usar una lista como clave (TypeError).
