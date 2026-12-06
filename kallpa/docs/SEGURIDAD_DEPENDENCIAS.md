# Revisión de dependencias (cadena de suministro)

**Fecha de revisión:** 5 de diciembre de 2026.

## Por qué importa
En 2026 hubo varios ataques a paquetes conocidos de PyPI: LiteLLM (marzo y noviembre), elementary-data, el Agent Framework de Microsoft (17 de noviembre) y campañas tipo *Shai-Hulud* que también comprometieron GitHub Actions, Docker Hub y npm. Un patrón repetido fue dejar un archivo `.pth` que roba credenciales apenas arranca Python, sin necesidad de importar nada.

## Qué hicimos
1. **Mínimo de dependencias.** Solo 11 paquetes directos, todos de proyectos muy conocidos. **No usamos** SDKs de IA (`groq`, `openai`, `litellm`, frameworks de agentes): llamamos a Groq y Ollama con `httpx` directamente.
2. **Versiones fijadas con huella.** `requirements.lock` fija cada versión con sus hashes SHA-256 (613 huellas). Con `--require-hashes`, pip rechaza cualquier archivo distinto al revisado.
3. **Solo binarios oficiales** (`--only-binary=:all:`): no se ejecutan scripts de instalación (`setup.py`) de terceros.
4. **Período de espera de 7 días.** El lock se generó solo con versiones publicadas antes del 28 de noviembre de 2026. Los ataques suelen detectarse y retirarse en horas o días (la versión maliciosa del Agent Framework se retiró en 31 minutos). Dependabot también espera 7 días antes de proponer una actualización.
5. **Auditoría de vulnerabilidades:** `pip-audit` sin hallazgos. La primera revisión encontró 10 avisos en `starlette 0.52.1` (PYSEC-2026-161, -248, -249, -2280, -2281); se subió a `starlette 1.10.0` y `fastapi 0.165.0`.
6. **Búsqueda de archivos `.pth`:** ninguno en el entorno. CI falla si aparece uno inesperado.
7. **Análisis del código propio:** `bandit` sin hallazgos y `ruff` con reglas de seguridad (`S`).
8. **GitHub Actions** fijadas por SHA de commit (no por etiqueta), con permisos de solo lectura y sin secretos.

## Dependencias de ejecución (`requirements.lock`)
| Paquete | Versión | Para qué | Proyecto |
|---|---|---|---|
| fastapi | 0.165.0 | API web | github.com/fastapi/fastapi |
| starlette | 1.10.0 | Base de FastAPI | github.com/Kludex/starlette |
| uvicorn | 0.49.0 | Servidor web | github.com/encode/uvicorn |
| pydantic / pydantic-core | 2.14.4 / 2.50.5 | Validación de datos de entrada | github.com/pydantic/pydantic |
| numpy | 2.4.6 | Cálculo numérico | github.com/numpy/numpy |
| pandas | 3.0.6 | Tablas de datos | github.com/pandas-dev/pandas |
| scikit-learn | 1.8.0 | Modelos de ML | github.com/scikit-learn/scikit-learn |
| scipy | 1.18.1 | Requerido por scikit-learn | github.com/scipy/scipy |
| joblib / threadpoolctl | 1.5.3 / 3.8.0 | Guardar modelos / requerido por scikit-learn | github.com/joblib |
| httpx / httpcore / h11 / anyio | 0.28.1 / 1.0.9 / 0.16.0 / 4.16.0 | Llamadas HTTP a Groq y Ollama | github.com/encode/httpx |
| sqlalchemy / greenlet | 2.0.58 / 3.5.6 | Base de datos (SQLite y Postgres) | github.com/sqlalchemy/sqlalchemy |
| psycopg / psycopg-binary | 3.3.9 | Conector de Postgres (Neon) | github.com/psycopg/psycopg |
| opentelemetry-api | 1.45.2 | Requerido por FastAPI | github.com/open-telemetry/opentelemetry-python |
| certifi, idna, click, tzdata, python-dateutil, typing-extensions, typing-inspection, annotated-types, annotated-doc | — | Dependencias de las anteriores | proyectos oficiales de Python y Pydantic |

Herramientas solo de desarrollo (`requirements-dev.lock`): pytest, ruff, bandit y pip-audit.

## Cómo actualizar con seguridad
```bash
uv pip compile requirements.in --universal --python-version 3.13 --generate-hashes \
  --exclude-newer "$(date -u -d '7 days ago' +%Y-%m-%dT00:00:00Z)" -o requirements.lock
pip-audit -r requirements.lock --require-hashes --disable-pip
```
Revisa el diff del lock antes de aceptarlo. Si aparece un paquete nuevo que no esperabas, investígalo antes de unirlo.

## Lo que NO cubre
Ninguna medida es perfecta. Un paquete legítimo podría ser comprometido y no detectarse en 7 días. Por eso, además: nada de secretos en CI, claves de Groq personales y fáciles de revocar, y permisos mínimos en todo.
