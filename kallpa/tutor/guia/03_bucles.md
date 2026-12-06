# Bucles (for y while)
## Idea clave
Un bucle repite instrucciones. for recorre los elementos de una lista o un rango de números; while repite mientras una condición sea verdadera. Para acumular (sumar, contar) necesitas una variable creada antes del bucle.
## Pregunta guía
¿Qué cosa se repite en tu problema? ¿Qué valor tienes que ir guardando o acumulando en cada vuelta, y con qué valor debe empezar?
## Pista
Para sumar solo algunos elementos (por ejemplo, los números pares de una lista), combina el bucle con un if adentro. Para saber si un número es par, piensa en el residuo de dividirlo entre 2 (el operador %). range(n) va de 0 a n-1.
## Ejemplo parecido
dias_calurosos = 0
para cada temperatura en la lista de la semana:
    si la temperatura es mayor que 30: dias_calurosos aumenta en 1
## Errores comunes
Olvidar actualizar la variable en un while (bucle infinito), empezar el acumulador dentro del bucle (se reinicia cada vuelta) o salirse del rango de una lista (IndexError).
