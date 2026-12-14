# Guía de despliegue en la nube (todo gratis)

Orden: **GitHub → Groq → Neon → Render**. Unos 30 minutos la primera vez.

## 1. GitHub (el código)
1. Crea una cuenta en https://github.com y **activa la verificación en dos pasos** (Settings → Password and authentication).
2. Crea un repositorio **privado** llamado `kallpa` (sin README, porque ya lo tenemos).
3. En la carpeta del proyecto:
   ```bash
   git init -b main
   git add .
   git commit -m "KALLPA: versión inicial"
   git remote add origin https://github.com/TU_USUARIO/kallpa.git
   git push -u origin main
   ```
   La primera vez, Git abrirá el navegador para iniciar sesión. **No pegues tokens en la URL ni en archivos.**
4. Agrega a tus compañeros: Settings → Collaborators → Add people.
5. Protege `main`: Settings → Branches → Add rule → `main` → "Require a pull request" y "Require status checks to pass" (elige el check **CI**).
6. Revisa la pestaña **Actions**: el flujo CI debe salir en verde (auditoría, pruebas, entrenamiento y evaluación). El reporte queda descargable como artefacto.

## 2. Groq (la IA grande)
1. Entra a https://console.groq.com con tu cuenta y crea una **API key** (API Keys → Create).
2. Cópiala una sola vez. Va en tu `.env` (para programar) y en Render (para el link).
3. Recomendación: una clave para la app en Render y otra personal por cada compañero. Los límites gratuitos son por organización y por modelo.

## 3. Neon (la base de datos)
1. Entra a https://neon.com → crea un proyecto `kallpa` (región: la más cercana disponible, por ejemplo São Paulo o US East).
2. Copia la **connection string** (empieza con `postgresql://` y termina en `?sslmode=require`).
3. Esa cadena es un secreto: va solo en Render como `DATABASE_URL`.

## 4. Render (el link para todos)
1. Entra a https://render.com con tu cuenta de GitHub.
2. **New → Blueprint** → elige el repositorio `kallpa`. Render lee `render.yaml`.
3. Te pedirá los secretos:
   - `GROQ_API_KEY`: la clave de Groq.
   - `DATABASE_URL`: la cadena de Neon.
   - `KALLPA_DEMO_PASSWORD`: una contraseña de 12 caracteres o más. Es la primera clave de `admin1`, que creará la suya al entrar.
4. Crea el servicio. La primera construcción instala, entrena y evalúa (unos minutos).
5. Abre `https://kallpa-xxxx.onrender.com`. Desde ahora, **cada vez que se une algo a `main` y la CI pasa, Render se actualiza solo** (`autoDeployTrigger: checksPass`).

> El plan gratuito de Render se duerme tras 15 minutos sin visitas; la siguiente visita tarda alrededor de un minuto en despertar. **El día de la demo, abre el link 2 o 3 minutos antes.**

## Cuentas de demostración
| Usuario | Clave |
|---|---|
| `alumno1`, `alumno2`, `alumno3` | `alumnodemo2026` |
| `consejero1` | `consejerodemo2026` |
| `docente1` | `docentedemo2026` |

Son fáciles a propósito y solo muestran datos simulados. Nadie puede cambiarlas desde la página, y vuelven a estos
valores en cada arranque. `admin1` no tiene clave fácil porque puede crear cuentas. **Antes de usar datos reales, pon
`KALLPA_CLAVES_DEMO=0` en Render y cambia o elimina estas cuentas.**

## 5. Colab y Ollama (opcional, para comparar modelos)
Para el informe ("modelo grande vs. pequeño"):
1. En Colab, instala Ollama, descarga `qwen3.5:2b` y exponlo con un túnel **https** temporal.
2. En tu `.env` local: `OLLAMA_URL=https://…` (KALLPA solo acepta Ollama local o por https).
3. Ejecuta `python -m kallpa.cli compare-models --providers groq,ollama,offline`.
4. Apaga el túnel al terminar.

## Si algo falla
| Síntoma | Solución |
|---|---|
| "Host no permitido" | Agrega tu dominio en `KALLPA_ALLOWED_HOSTS` (Render lo detecta solo) |
| El tutor responde "vía offline" | Falta `GROQ_API_KEY` o se alcanzó el límite diario: revisa con `python -m kallpa.cli check` |
| `admin1` pide crear una contraseña | Es a propósito: el administrador no puede usar la que comparten las cuentas demo. Entra con la demo una vez y crea la tuya |
| No puedo iniciar sesión | `KALLPA_DEMO_PASSWORD` no estaba definida al primer arranque: crea usuarios con `python -m kallpa.cli create-user` |
| CI en rojo por `pip-audit` | Apareció una vulnerabilidad nueva: actualiza el lock siguiendo docs/SEGURIDAD_DEPENDENCIAS.md |

## Si se filtra una clave
1. Revócala de inmediato (Groq: API Keys → Delete; Neon: Reset password).
2. Crea una nueva y actualízala en Render (Environment).
3. Si llegó a GitHub, borrarla del archivo no basta (queda en el historial): revócala siempre.
