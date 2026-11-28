# Imagem do Lambda: Python 3.12 + Chromium do Playwright (Lambda não aceita zip com navegador).
# Build (precisa de Docker na sua máquina):
#   docker build --platform linux/amd64 --provenance=false -t rpa-prime .
FROM mcr.microsoft.com/playwright/python:v1.65.2-noble

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    LAMBDA_TASK_ROOT=/var/task \
    HOME=/tmp

WORKDIR ${LAMBDA_TASK_ROOT}

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt awslambdaric

COPY config.py rpa_prime.py rpa_veiculos.py rodar_todos.py lambda_function.py ./

ENTRYPOINT ["python", "-m", "awslambdaric"]
CMD ["lambda_function.handler"]
