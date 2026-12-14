# La web

React, Vite y TypeScript. Es la única interfaz del proyecto.

- La portada, las historias, la evidencia y la página de datos son públicas.
- Las demás pantallas piden ingresar y usan la API real (`kallpa/web/app.py`). Cada rol ve las suyas: la lista está en `src/web/Web.tsx`.
- `src/web/sesion.ts` guarda quién entró. Al salir se borra todo lo que la pestaña recordaba.
- Para probarla en tu computadora, deja corriendo `python -m kallpa.cli serve` y en otra ventana `npm run dev`.

## Cambiarla

```
cd web
npm ci
npm run dev      # verla en http://localhost:5200
npm run build    # actualiza kallpa/web/static/nueva
```

Sube también `kallpa/web/static/nueva`: Render publica esa carpeta tal cual.

## Fotos

`campus.webp` es de El Surquillano, Wikimedia Commons, CC0. Las demás vienen de las plantillas de diseño usadas como base: falta confirmar su licencia.
