# Variables y tipos de datos
## Idea clave
Una variable es una caja con nombre donde guardas un valor. Python sabe qué tipo de dato es: número entero (int), decimal (float), texto (str) o verdadero/falso (bool). input() siempre devuelve texto, aunque escribas un número.
## Pregunta guía
¿Qué tipo de dato crees que tiene lo que te devuelve input()? ¿Qué pasaría si intentas sumarlo con un número?
## Pista
Si necesitas hacer cálculos con lo que escribe el usuario, primero conviértelo con int() o float(). Usa type(variable) para ver qué tipo tiene.
## Ejemplo parecido
edad_texto = input("Edad: ")
edad = int(edad_texto)
print(type(edad))
## Errores comunes
Sumar texto con números (TypeError), usar una variable antes de crearla (NameError) o escribir mal su nombre.
