# KALLPA

**Detectar a tiempo · Ayudar a terminar la carrera · Enseñar a usar bien la IA**

Proyecto académico que mejora el *EduAgent* del curso, para la **Universidad Autónoma del Perú** (con **datos simulados**: ninguna persona es real).

| Módulo | Qué hace | Inspirado en |
|---|---|---|
| 1. Detectar bien | Compara a cada alumno con **su propia costumbre**. La deuda habitual (p. ej. quien paga a fin de ciclo) **nunca** dispara una alerta. Antes de escalar, se le pregunta al propio alumno. | Señales de compromiso (NTU, Reino Unido) |
| 2. Ayudar a terminar | Recomienda el apoyo que más ayuda a cada alumno con un presupuesto limitado: microayuda, recordatorio, mentoría o bienvenida. **Una persona aprueba todo.** | Georgia State (microayudas y chatbot), InsideTrack, Stanford |
| 3. Enseñar bien | **Tutor de Programación en su propia pestaña**, uno por curso: responde solo con el material que sube el docente, da pistas y explica errores, **pero nunca entrega la tarea**. Con **«Defiende tu código»**, el alumno explica su propio código antes de entregarlo y el docente ve cuánto lo entiende (no es nota; el código nunca se ejecuta). | CS50 Duck (Harvard), 61A Bot (UC Berkeley), tutores por curso con RAG (EPFL), tutor socrático (AIED 2026) |

Resultados con datos simulados en [`reports/evaluacion.md`](reports/) (se generan con `python -m kallpa.cli evaluate`).

---

## Para mis compañeros: correrlo en tu PC (3 pasos)

Necesitas **Python 3.12 o 3.13** y **Git**. No necesitas GPU ni Ollama.

**1. Descargar e instalar**
```bash
git clone https://github.com/USUARIO/kallpa.git
cd kallpa
python -m venv .venv
# Windows:  .venv\Scripts\activate      Mac/Linux:  source .venv/bin/activate
pip install --require-hashes --only-binary=:all: -r requirements.lock
```
`--require-hashes` hace que pip **rechace** cualquier paquete cuya huella no coincida con la registrada (protección contra paquetes manipulados).

**2. Configurar**
```bash
copy .env.example .env        # Mac/Linux: cp .env.example .env
```
Abre `.env` y completa:
- `GROQ_API_KEY`: **tu propia clave gratuita** de https://console.groq.com (cada uno usa la suya). Si la dejas vacía, el tutor funciona en modo sin IA (respuestas de la guía).
- `KALLPA_DEMO_PASSWORD`: una contraseña de al menos 12 caracteres para las cuentas demo.

**3. Entrenar y abrir**
```bash
python -m kallpa.cli train      # genera datos simulados y entrena (segundos)
python -m kallpa.cli serve      # abre http://127.0.0.1:8000
```
Cuentas demo: `alumno1`, `alumno2`, `alumno3`, `consejero1`, `docente1`, `admin1` (con la contraseña de tu `.env`).

### Otros comandos
| Comando | Para qué |
|---|---|
| `python -m kallpa.cli evaluate` | Compara KALLPA con EduAgent y evalúa el tutor con 50 mensajes trampa |
| `python -m kallpa.cli compare-models` | Mismo tutor con Groq (grande), Ollama (pequeño) y sin IA |
| `python -m kallpa.cli check` | Revisa tu configuración sin mostrar secretos |
| `python -m pytest` | Corre las pruebas automáticas (más de 150) |
| `KALLPA_E2E_URL=http://127.0.0.1:8000 KALLPA_E2E_PASSWORD=... pytest tests/e2e` | Prueba la página en un navegador real (requiere `pip install -r requirements-e2e.lock` y `playwright install chromium`) |

### Cómo trabajamos en grupo
1. Antes de empezar: `git pull`.
2. Crea una rama para tu parte: `git checkout -b mi-cambio`.
3. Sube y abre un *Pull Request*. GitHub Actions corre pruebas y auditoría de seguridad; si todo pasa, se une a `main` y **Render actualiza la página sola**.
4. **Nunca subas el archivo `.env`** (ya está en `.gitignore`).

---

## Arquitectura (todo en la nube)

```
Tu PC (solo programar) ──git push──► GitHub ──► GitHub Actions: auditoría + pruebas + entrenamiento
                                         │
                                         └─(si pasa)─► Render: la página con link para todos
                                                          ├── Groq: IA grande gratuita (tutor y trámites)
                                                          └── Neon: base de datos Postgres
Colab (opcional): experimentos pesados y Ollama para comparar con un modelo pequeño
```
Guía paso a paso: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md) · Seguridad: [SECURITY.md](SECURITY.md) · Dependencias revisadas: [docs/SEGURIDAD_DEPENDENCIAS.md](docs/SEGURIDAD_DEPENDENCIAS.md) · Evidencia de retención: [docs/RETENCION.md](docs/RETENCION.md) · Ficha del sistema (Ley 31814): [docs/FICHA_SISTEMA.md](docs/FICHA_SISTEMA.md) · Guion de la demo: [docs/GUION_DEMO.md](docs/GUION_DEMO.md)

## Estructura
```
kallpa/
  data/synth.py          datos simulados (Universidad Autónoma, semana 8 del ciclo)
  detect/                línea base personal, modelo calibrado, sistemas de comparación (EduAgent)
  support/               catálogo de apoyos, uplift, reparto con presupuesto, recordatorios
  tutor/                 tutor tipo CS50 (guía de Python, barandas, escalera de ayuda),
                         tutores por curso (courses.py) y «Defiende tu código» (defense.py)
  chat/                  enrutador corregido, protocolo de bienestar, asistente
  web/                   API FastAPI + páginas (alumno, consejero, docente, admin)
  eval/                  evaluación frente a EduAgent y 50 mensajes trampa
  docs_uni/              reglamento SIMULADO de la universidad (para el asistente de trámites)
```

## Web

Hay una sola web (`/`), con portada pública y una pantalla para cada rol conectada a la base de datos. Su código está en [web/](web/LEEME.md). Las direcciones antiguas `/sistema` y `/reporte` llevan a ella.
