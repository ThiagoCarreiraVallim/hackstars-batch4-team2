"""Roda as coletas do Prime em sequência.

Plano padrão:
  - veiculos:    todos os clientes (cada empresa tem a sua frota)
  - precos_rede: só o cliente PRIME_CLIENTE_PRECOS (ou o primeiro de PRIME_CLIENTES), porque a tabela de preços é da rede e
                 vem igual para todas as empresas do mesmo estado (MT)

Uso: python rodar_todos.py                  (veiculos de todos + precos_rede)
     python rodar_todos.py veiculos         (só veículos, todos os clientes)
     python rodar_todos.py precos_rede      (só preços, um cliente)
     python rodar_todos.py veiculos <codigo> (veículos só desse cliente)

Pausas entre coletas para respeitar o limite de requisições do site. Se uma coleta falhar,
registra o erro e segue para a próxima (sem tentar de novo).
"""
import random
import sys
import time

import config
import rpa_prime
import rpa_veiculos

PAUSA_MESMO_CLIENTE = (20, 40)  # segundos
PAUSA_OUTRO_CLIENTE = (45, 90)
MODULOS = {"precos_rede": rpa_prime, "veiculos": rpa_veiculos}


def montar_plano(coletas=("veiculos", "precos_rede"), clientes=None):
    """Lista de (cliente, coleta). `clientes` só filtra os veículos."""
    plano = []
    for coleta in coletas:
        if coleta == "precos_rede":
            plano.append((config.cliente_precos(), coleta))
        elif coleta == "veiculos":
            plano.extend((c, coleta) for c in (clientes or config.clientes()))
        else:
            raise ValueError(f"Coleta desconhecida: {coleta}. Válidas: {list(MODULOS)}")
    for cliente, _ in plano:
        if cliente not in config.clientes():
            raise ValueError(f"Cliente desconhecido: {cliente}. Válidos: {list(config.clientes())}")
    return plano


def dormir(faixa, motivo):
    s = random.uniform(*faixa)
    print(f"... aguardando {s:.0f}s ({motivo})")
    time.sleep(s)


def executar(plano):
    """Retorna {(cliente, coleta): "ok" | "ERRO: ..."}."""
    resultado = {}
    anterior = None
    for cliente, coleta in plano:
        if anterior is not None:
            if anterior == cliente:
                dormir(PAUSA_MESMO_CLIENTE, "entre relatórios")
            else:
                dormir(PAUSA_OUTRO_CLIENTE, "entre clientes")
        anterior = cliente
        print(f"\n=== {cliente} - {config.clientes()[cliente]}: {coleta} ===")
        try:
            MODULOS[coleta].main(cliente)
            resultado[(cliente, coleta)] = "ok"
        except SystemExit as e:
            resultado[(cliente, coleta)] = f"ERRO: {e.code}"
        except Exception as e:  # noqa: BLE001 - segue para a próxima e mostra no resumo
            resultado[(cliente, coleta)] = f"ERRO: {e!r}"
    print("\nResumo")
    for (cliente, coleta), r in resultado.items():
        print(f"  {cliente} {coleta}: {r}")
    return resultado


if __name__ == "__main__":
    config.carregar_env()
    args = sys.argv[1:]
    coletas = [a for a in args if a in MODULOS] or ["veiculos", "precos_rede"]
    clientes = [a for a in args if a not in MODULOS] or None
    try:
        plano = montar_plano(coletas, clientes)
    except ValueError as e:
        sys.exit(str(e))
    sys.exit(0 if all(r == "ok" for r in executar(plano).values()) else 1)
