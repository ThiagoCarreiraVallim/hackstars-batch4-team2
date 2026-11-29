"""Textos fixos dos avisos ativos (contrato C1), sem LLM: o aviso sai igual e rápido.

Estilo do `core/prompt.py`: pt-BR, sem emoji, negrito só em placa, prazo e protocolo, no
máximo 4 linhas. Datas no fuso de Cuiabá. Só o primeiro nome da pessoa (LGPD).
"""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from agent.backend.modelos import Pessoa

PAPEIS_GESTOR = frozenset({"gestor_filial", "gestao_frota", "diretoria"})

STATUS_CHAMADO = {
    "novo": "aberto, aguardando análise",
    "aberto": "aberto, aguardando análise",
    "em_tratamento": "em tratamento",
    "em_andamento": "em tratamento",
    "aguardando": "aguardando peça ou serviço",
    "resolvido": "resolvido",
    "cancelado": "cancelado",
}

SITUACAO_EMPRESTIMO = {
    "solicitado": "solicitado, aguardando autorização",
    "autorizado": "autorizado",
    "recusado": "recusado",
    "retirado": "retirado",
    "devolvido": "devolvido",
    "cancelado": "cancelado",
}

POSICAO_FOTO = {
    "frente": "da frente",
    "traseira": "da traseira",
    "lateral_direita": "da lateral direita",
    "lateral_esquerda": "da lateral esquerda",
    "painel_hodometro": "do painel",
    "painel": "do painel",
}


def _legivel(mapa: dict[str, str], valor: str) -> str:
    return mapa.get(valor, valor.replace("_", " "))


def posicao_legivel(posicao: str) -> str:
    return POSICAO_FOTO.get(posicao, "de " + posicao.replace("_", " "))


def _juntar(itens: list[str]) -> str:
    return itens[0] if len(itens) == 1 else ", ".join(itens[:-1]) + " e " + itens[-1]


def data_aviso(valor: datetime) -> str:
    """'sexta, 05/12 às 17:00' no fuso de Cuiabá."""
    # import tardio: agent.core carrega o LangGraph, e o app só o carrega sob demanda
    from agent.core.contexto import FUSO_MT
    from agent.core.prompt import DIAS

    local = valor.astimezone(FUSO_MT)
    return f"{DIAS[local.weekday()]}, {local:%d/%m} às {local:%H:%M}"


def hora_aviso(valor: datetime) -> str:
    from agent.core.contexto import FUSO_MT

    return f"{valor.astimezone(FUSO_MT):%H:%M}"


def eh_gestor(pessoa: Pessoa) -> bool:
    return pessoa.papel in PAPEIS_GESTOR


def _checklist(tipo: str, dados: dict, nome: str, gestor: bool) -> str:
    placa = dados["placa"]
    prazo = data_aviso(dados["prazo"])
    ate = dados.get("aprovacao_ate")
    if tipo == "checklist_lembrete":
        if gestor:
            return (
                f"O checklist semanal do veículo *{placa}* ainda não foi entregue. "
                f"Prazo: *{prazo}*. Os condutores já foram lembrados por aqui."
            )
        return (
            f"Olá, {nome}. O checklist semanal do veículo *{placa}* vence *{prazo}*.\n"
            "São as fotos da frente, traseira, laterais e do painel, e leva cerca de 2 minutos.\n"
            "Se não for entregue até lá, o cartão de combustível é bloqueado automaticamente. "
            'Responda "checklist" aqui para fazer agora.'
        )
    if tipo == "checklist_bloqueio":
        if gestor:
            return (
                f"Veículo *{placa}* bloqueado: o checklist semanal não foi entregue até "
                f"*{prazo}*. Os condutores já foram avisados por aqui."
            )
        return (
            f"{nome}, o veículo *{placa}* foi bloqueado: o checklist semanal não foi entregue "
            f"até *{prazo}*.\n"
            "O abastecimento fica parado até o checklist ser enviado e aprovado (até 10 "
            "minutos). Qualquer pessoa que usa o veículo pode fazer. "
            'Responda "checklist" para começar.'
        )
    if tipo == "checklist_em_aprovacao":
        quando = f"*{hora_aviso(ate)}*" if ate else "em até 10 minutos"
        if gestor:
            return (
                f"O checklist do veículo *{placa}* chegou fora do prazo. A aprovação "
                f"automática acontece {'às ' + quando if ate else quando}. "
                'Para aprovar agora, responda "aprovar".'
            )
        return (
            f"Recebemos o checklist do veículo *{placa}* fora do prazo. Ele está em aprovação "
            f"e o veículo é liberado automaticamente {'até ' + quando if ate else quando}, "
            "ou antes, se o gestor aprovar."
        )
    # checklist_liberado
    if gestor:
        return f"Veículo *{placa}* liberado: checklist aprovado."
    return f"Checklist do veículo *{placa}* aprovado. O cartão de combustível está liberado."


def _foto(dados: dict) -> str:
    posicoes = list(dict.fromkeys(posicao_legivel(p) for p in dados["posicoes"]))
    motivo = f" ({dados['motivo']})" if dados.get("motivo") else ""
    placa = dados["placa"]
    if len(posicoes) == 1:
        inicio = f"A foto {posicoes[0]} do checklist do veículo *{placa}* não pôde ser validada"
        fim = "Envie uma nova foto pelo app FrotAI, na aba Checklist."
    else:
        inicio = (
            f"As fotos {_juntar(posicoes)} do checklist do veículo *{placa}* "
            "não puderam ser validadas"
        )
        fim = "Envie novas fotos pelo app FrotAI, na aba Checklist."
    return f"{inicio}{motivo}. {fim}"


def texto_aviso(tipo: str, dados: dict, pessoa: Pessoa) -> str:
    """Texto do aviso para a pessoa (variante condutor ou gestor). `dados` já validado."""
    nome = pessoa.nome.split()[0]
    gestor = eh_gestor(pessoa)
    if tipo.startswith("checklist_") and tipo != "checklist_foto_reprovada":
        return _checklist(tipo, dados, nome, gestor)
    if tipo == "checklist_foto_reprovada":
        return _foto(dados)
    if tipo == "chamado_atualizado":
        com = f", com {dados['responsavel']}" if dados.get("responsavel") else ""
        status = _legivel(STATUS_CHAMADO, dados["status"])
        return f"Seu chamado *{dados['protocolo']}* está {status}{com}."
    if tipo == "emprestimo_atualizado":
        situacao = _legivel(SITUACAO_EMPRESTIMO, dados["situacao"])
        return f"O empréstimo *{dados['codigo']}* do veículo *{dados['placa']}* está {situacao}."
    raise ValueError(f"tipo de aviso desconhecido: {tipo}")
