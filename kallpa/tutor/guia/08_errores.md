# Errores frecuentes y cómo leerlos
## Cómo leer un error
Lee el mensaje de abajo hacia arriba: la última línea dice el tipo de error y la línea anterior indica en qué línea de tu código ocurrió. El error no es un fracaso: es una pista.
## IndexError
IndexError: list index out of range significa que pediste una posición que no existe en la lista. Si la lista tiene 5 elementos, sus índices van de 0 a 4. Pregunta guía: ¿hasta qué número llega tu bucle y cuántos elementos tiene la lista?
## TypeError
TypeError significa que usaste un tipo de dato donde no corresponde, por ejemplo sumar texto con un número o llamar a una función con argumentos de más o de menos. Pregunta guía: ¿qué tipo tiene cada variable de esa línea? Prueba con type().
## NameError
NameError: name 'x' is not defined significa que usas una variable o función que Python no conoce: no la creaste antes o está mal escrita. Pregunta guía: ¿en qué línea creas esa variable y está escrita igual (mayúsculas incluidas)?
## IndentationError
IndentationError significa que la sangría no es coherente. Todo lo que está dentro de un if, for, while o def debe tener los mismos espacios. Pregunta guía: ¿todas las líneas del bloque empiezan con la misma cantidad de espacios?
## ValueError
ValueError aparece, por ejemplo, con int("hola"): el tipo es correcto (texto) pero el valor no se puede convertir. Pregunta guía: ¿qué escribió exactamente el usuario antes de convertirlo?
## ZeroDivisionError
ZeroDivisionError significa que dividiste entre cero. Pregunta guía: ¿en qué caso tu divisor puede valer 0 y cómo lo revisarías antes de dividir?
## KeyError
KeyError significa que pediste una clave que no existe en el diccionario. Pregunta guía: ¿esa clave se agregó antes? Prueba con dic.get(clave).
## SyntaxError
SyntaxError significa que Python no entiende cómo está escrita una línea: faltan dos puntos, paréntesis o comillas, o usaste = en vez de ==. Pregunta guía: ¿la línea que marca el error tiene todo lo que abre bien cerrado?
