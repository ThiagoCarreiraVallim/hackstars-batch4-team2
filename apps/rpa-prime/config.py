"""Configuração comum: ambiente (local ou Lambda), fuso, credenciais, S3 e Chromium.

Nada sensível fica no código. Tudo vem do ambiente:
  - local: arquivo .env (fora do git), modelo em .env.example
  - Lambda: segredo do Secrets Manager (PRIME_SECRET_ID) com as mesmas chaves do .env
"""
import datetime
import json
import os
from pathlib import Path
from zoneinfo import ZoneInfo

PASTA = Path(__file__).parent
EM_LAMBDA = "AWS_LAMBDA_FUNCTION_NAME" in os.environ
FUSO = ZoneInfo(os.environ.get("TZ_RELATORIO", "America/Sao_Paulo"))

# Chaves que podem vir do segredo do Secrets Manager (JSON com estes nomes).
CHAVES_SEGREDO = ("PRIME_USER", "PRIME_PASS", "PRIME_CLIENTES", "PRIME_CLIENTE_PRECOS", "PRIME_PRECOS_UFS", "PRIME_PRECOS_CIDADES")

# Flags exigidas para o Chromium rodar em container/Lambda (sem sandbox do kernel, /dev/shm pequeno).
ARGS_CHROMIUM = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]


def carregar_env(caminho=".env"):
    """Carrega o .env (se existir) e o segredo do Secrets Manager (se PRIME_SECRET_ID existir).

    Não sobrescreve variáveis já definidas no ambiente.
    """
    p = PASTA / caminho
    if p.exists():
        for linha in p.read_text(encoding="utf-8").splitlines():
            if "=" in linha and not linha.startswith("#"):
                k, v = linha.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

    segredo = os.environ.get("PRIME_SECRET_ID")
    if segredo and not os.environ.get("_PRIME_SEGREDO_CARREGADO"):
        import boto3

        valor = json.loads(boto3.client("secretsmanager").get_secret_value(SecretId=segredo)["SecretString"])
        for chave in CHAVES_SEGREDO:
            if valor.get(chave):
                os.environ.setdefault(chave, str(valor[chave]))
        os.environ["_PRIME_SEGREDO_CARREGADO"] = "1"


def obrigatoria(nome):
    valor = os.environ.get(nome, "").strip()
    if not valor:
        raise RuntimeError(f"Variável {nome} não definida (veja .env.example)")
    return valor


def clientes():
    """PRIME_CLIENTES no formato codigo:nome,codigo:nome -> {"codigo": "nome"}."""
    resultado = {}
    for item in obrigatoria("PRIME_CLIENTES").split(","):
        codigo, _, nome = item.strip().partition(":")
        if not codigo or not nome:
            raise RuntimeError("PRIME_CLIENTES deve ser codigo:nome separados por vírgula")
        resultado[codigo.strip()] = nome.strip()
    return resultado


def cliente_precos():
    """Empresa usada no Preços da Rede (a tabela é igual para todas do mesmo estado)."""
    return os.environ.get("PRIME_CLIENTE_PRECOS", "").strip() or next(iter(clientes()))


def _lista(nome, padrao=()):
    itens = [i.strip() for i in os.environ.get(nome, "").split(",") if i.strip()]
    return itens or list(padrao)


def precos_ufs():
    """UFs do Preços da Rede (PRIME_PRECOS_UFS, separadas por vírgula; padrão MT)."""
    return [u.upper() for u in _lista("PRIME_PRECOS_UFS", ("MT",))]


def precos_cidades():
    """Cidades do Preços da Rede (PRIME_PRECOS_CIDADES). Lista vazia = TODAS."""
    return _lista("PRIME_PRECOS_CIDADES")


def precos_max_paginas():
    """Teto de páginas por relatório (PRIME_PRECOS_MAX_PAGINAS, padrão 200)."""
    try:
        return max(1, int(os.environ.get("PRIME_PRECOS_MAX_PAGINAS", "200")))
    except ValueError:
        return 200


def credenciais():
    return obrigatoria("PRIME_USER"), obrigatoria("PRIME_PASS")


def agora():
    return datetime.datetime.now(FUSO)


def pasta_saida():
    """Lambda só grava em /tmp."""
    base = os.environ.get("OUT_DIR") or ("/tmp/rpa-prime" if EM_LAMBDA else str(PASTA / "saida"))
    return Path(base)


def pasta_s3(cliente):
    """dados_prime/<codigo> - <nome>, a mesma convenção das pastas já existentes no bucket."""
    return f"dados_prime/{cliente} - {clientes()[cliente]}"


def s3_client():
    """Credenciais pela cadeia padrão da AWS: role no Lambda; local, AWS_PROFILE ou chaves no ambiente."""
    import boto3

    return boto3.client("s3")


def bucket():
    return obrigatoria("S3_BUCKET")
