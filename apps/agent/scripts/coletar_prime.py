"""Coleta incremental da API Prime (abastecimentos, veículos e condutores) por empresa.

Configuração no .env (ver .env.example e README, seção "Coleta de dados do Prime"):
    PRIME_EMPRESAS=1001=Empresa A,1002=Empresa B
    PRIME_CHAVE_1001=<@key da tela Integrações do Prime>

Uso (em apps/agent):
    uv run python scripts/coletar_prime.py                      # uma rodada, só o que é novo
    uv run python scripts/coletar_prime.py --empresas 1001      # só uma empresa
    uv run python scripts/coletar_prime.py --desde 2025-01-01   # recoleta a partir da data
    uv run python scripts/coletar_prime.py --loop               # a cada PRIME_COLETA_INTERVALO_H

No Docker o serviço coletor-prime roda com --loop:
    docker compose exec coletor-prime python scripts/coletar_prime.py   # rodada manual
"""

from agent.prime.coleta import main

if __name__ == "__main__":
    raise SystemExit(main())
