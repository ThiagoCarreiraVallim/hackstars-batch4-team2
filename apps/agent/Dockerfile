# Agente de WhatsApp (FastAPI + uvicorn). Build: docker build -t frota-agent .
FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /uvx /bin/

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PYTHONUNBUFFERED=1

WORKDIR /app

# dependências primeiro (camada em cache enquanto o uv.lock não muda)
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY agent ./agent
COPY scripts ./scripts
RUN uv sync --frozen --no-dev && useradd --create-home --uid 10001 agente \
    && mkdir -p /app/dados && chown agente:agente /app/dados
USER agente

ENV PATH="/app/.venv/bin:$PATH"
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/saude')"
CMD ["uvicorn", "agent.app:app", "--host", "0.0.0.0", "--port", "8000"]
