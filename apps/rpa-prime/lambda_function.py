"""Entrada do AWS Lambda.

Eventos (agendados pelo EventBridge):
    {"coleta": "veiculos"}      veículos de todas as empresas (1x por dia, 05:00)
    {"coleta": "precos_rede"}   preços da rede, só uma empresa (05:15, 10:00 e 16:00)

Opcional: {"coleta": "veiculos", "clientes": ["<codigo>"]} limita os veículos a certas empresas.
Se alguma coleta falhar, a função termina com erro depois de tentar as demais.
Lambda tem limite de 15 min: veículos de 3 empresas levam uns 6 min.
Usuário, senha e empresas vêm do segredo PRIME_SECRET_ID (config.carregar_env).
"""
import json

import config
import rodar_todos


def handler(event, context):
    config.carregar_env()
    event = event or {}
    coleta = event.get("coleta")
    if coleta not in rodar_todos.MODULOS:
        raise ValueError(f"Informe 'coleta' em {list(rodar_todos.MODULOS)}; recebido: {coleta!r}")
    clientes = [str(c) for c in event["clientes"]] if event.get("clientes") else None

    resultado = rodar_todos.executar(rodar_todos.montar_plano([coleta], clientes))
    resumo = {f"{c}/{r}": status for (c, r), status in resultado.items()}
    print(json.dumps(resumo, ensure_ascii=False))
    if any(status != "ok" for status in resumo.values()):
        raise RuntimeError(f"Coletas com erro: {resumo}")
    return resumo
