# Cadenas de texto (strings)
## Idea clave
Un string es texto entre comillas. Puedes recorrerlo letra por letra, unirlo con +, y usar métodos como .upper(), .lower(), .strip(), .split() y .replace(). Los strings no se pueden modificar: los métodos devuelven uno nuevo.
## Pregunta guía
¿Tu problema trabaja con letras individuales, con palabras o con el texto completo?
## Pista
.split() separa un texto en una lista de palabras. Para comparar sin importar mayúsculas, pasa ambos textos a minúsculas con .lower(). Un f-string facilita mostrar variables: f"Hola {nombre}".
## Ejemplo parecido
frase = "hola mundo"
palabras = frase.split()
mostrar cuántas palabras hay con len(palabras)
## Errores comunes
Olvidar que .lower() devuelve un texto nuevo (hay que guardarlo), sumar texto con números sin str() (TypeError).
