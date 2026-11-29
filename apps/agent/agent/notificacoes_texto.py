"""Textos fixos dos avisos ativos (contrato C1), sem LLM: o aviso sai igual e rápido.

Estilo do `core/prompt.py`: pt-BR, sem emoji, negrito só em placa, prazo e protocolo, no
máximo 4 linhas. Datas no fuso de Cuiabá. Só o primeiro nome da pessoa (LGPD).

Exceção: os avisos de checklist ao condutor seguem os 5 estados da comunicação progressiva
do protótipo v14 (os mesmos textos do app /campo), com emoji e título em negrito.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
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


RODAPE_PRAZO = "Prazo semanal: todas as sextas-feiras, até as 17:00."
"""Fecha todo aviso de checklist ao condutor, menos o "Tudo em dia"."""

ANTECEDENCIA_LEMBRETE = timedelta(hours=24)
"""Lembrete com mais tempo que isto até o prazo vira "Lembrete amigável"."""


def _checklist_gestor(tipo: str, placa: str, prazo: str, ate: datetime | None) -> str:
    if tipo == "checklist_lembrete":
        return (
            f"O checklist semanal do veículo *{placa}* ainda não foi entregue. "
            f"Prazo: *{prazo}*. Os condutores já foram lembrados por aqui."
        )
    if tipo == "checklist_bloqueio":
        return (
            f"Veículo *{placa}* bloqueado: o checklist semanal não foi entregue até "
            f"*{prazo}*. Os condutores já foram avisados por aqui."
        )
    if tipo == "checklist_em_aprovacao":
        quando = f"às *{hora_aviso(ate)}*" if ate else "em até 10 minutos"
        return (
            f"O checklist do veículo *{placa}* chegou fora do prazo. A aprovação "
            f'automática acontece {quando}. Para aprovar agora, responda "aprovar".'
        )
    return f"Veículo *{placa}* liberado: checklist aprovado."


def _checklist_condutor(tipo: str, dados: dict, placa: str, prazo: str, agora: datetime) -> str:
    """Os 5 estados da comunicação progressiva (protótipo v14)."""
    if tipo == "checklist_liberado":
        return f"✅ *Tudo em dia!* · {placa}. Parabéns! Seu checklist está atualizado."
    if tipo == "checklist_lembrete":
        if dados["prazo"] - agora > ANTECEDENCIA_LEMBRETE:
            texto = (
                f"🕘 *Lembrete amigável* · {placa}. Seu checklist semanal está disponível. "
                "Reserve alguns segundos para atualizá-lo."
            )
        else:
            texto = (
                f"⚠ *Prazo próximo* · {placa}. Atualize seu checklist até *{prazo}* "
                "para evitar interrupções no abastecimento."
            )
    elif tipo == "checklist_bloqueio":
        texto = (
            f"🔒 *Regularização necessária* · {placa}. Abastecimento temporariamente "
            "indisponível. Regularize seu checklist ou solicite suporte ao gestor."
        )
    else:  # checklist_em_aprovacao
        ate = dados.get("aprovacao_ate")
        quando = f"até as *{hora_aviso(ate)}*" if ate else "em até 10 minutos"
        texto = f"⏳ *Quase lá* · {placa}. Checklist recebido. A liberação acontece {quando}."
    return f"{texto}\n{RODAPE_PRAZO}"


def _checklist(tipo: str, dados: dict, gestor: bool, agora: datetime) -> str:
    placa = dados["placa"]
    prazo = data_aviso(dados["prazo"])
    if gestor:
        return _checklist_gestor(tipo, placa, prazo, dados.get("aprovacao_ate"))
    return _checklist_condutor(tipo, dados, placa, prazo, agora)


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


def texto_aviso(tipo: str, dados: dict, pessoa: Pessoa, agora: datetime | None = None) -> str:
    """Texto do aviso para a pessoa (variante condutor ou gestor). `dados` já validado.

    `agora` (padrão: agora em UTC) separa "Lembrete amigável" de "Prazo próximo".
    """
    gestor = eh_gestor(pessoa)
    if tipo.startswith("checklist_") and tipo != "checklist_foto_reprovada":
        return _checklist(tipo, dados, gestor, agora or datetime.now(UTC))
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
