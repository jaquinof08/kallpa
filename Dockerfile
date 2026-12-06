# Imagen opcional (para correr KALLPA con Docker). Render no la necesita.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 \
    KALLPA_ENV=prod LLM_PROVIDER=offline LLM_FALLBACKS=offline DATABASE_URL=sqlite:////tmp/kallpa.db

WORKDIR /app
COPY requirements.lock .
RUN pip install --require-hashes --only-binary=:all: -r requirements.lock

COPY kallpa ./kallpa
COPY pyproject.toml .python-version ./
RUN python -m kallpa.cli train && python -m kallpa.cli evaluate --sin-tutor \
    && useradd --create-home --uid 10001 kallpa && chown -R kallpa /app

USER kallpa
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/health')"
CMD ["uvicorn", "kallpa.web.app:app", "--host", "0.0.0.0", "--port", "8000", "--no-server-header"]
