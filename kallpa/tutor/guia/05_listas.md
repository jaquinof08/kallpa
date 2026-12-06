# Listas
## Idea clave
Una lista guarda varios valores en orden: notas = [15, 12, 18]. Cada elemento tiene una posición (índice) que empieza en 0. len(lista) dice cuántos elementos tiene; el último índice es len(lista) - 1.
## Pregunta guía
¿Necesitas recorrer todos los elementos o solo algunos? ¿Te sirve más el elemento o su posición?
## Pista
Para agregar usa lista.append(valor). Para recorrer sin preocuparte por índices usa "for elemento in lista". Si necesitas ambos, usa enumerate().
## Ejemplo parecido
precios = [10, 25, 7]
mayor = precios[0]
para cada precio: si precio > mayor, mayor = precio
## Errores comunes
Pedir lista[len(lista)] (IndexError), modificar la lista mientras la recorres o confundir append con +.
