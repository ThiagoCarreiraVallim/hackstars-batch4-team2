"""Texto do aviso `emprestimo_atualizado` (F01, #45): um por situação do empréstimo.

A API manda `codigo`, `situacao`, `placa` e, quando tem, `departamento_origem`,
`departamento_destino`, `dias`, `motivo`, `motivo_recusa`, `devolucao_prevista`,
`km_rodados`, `problemas_novos` e `papel_destinatario` (quem recebe: `gestao_frota`,
`gestor_origem`, `solicitante`, `condutor` ou `executor`). Sem os opcionais, o texto encurta.
Estilo dos outros avisos: pt-BR, sem emoji, negrito só em placa e código. Nada de nome de
pessoa (LGPD).
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta, timezone

FUSO_CUIABA = timezone(timedelta(hours=-4))  # sem horário de verão

SITUACOES = {
    "solicitado": "aguardando autorização",
    "recusado": "recusado",
    "saida_pendente": "com o checklist de saída pendente",
    "emprestado": "emprestado",
    "devolucao_pendente": "com o checklist de devolução pendente",
    "devolvido": "devolvido",
    "cancelado": "cancelado",
}


def _data(valor: datetime | str | None) -> str | None:
    if not valor:
        return None
    if isinstance(valor, str):
        try:
            valor = datetime.fromisoformat(valor)
        except ValueError:
            return None
    if valor.tzinfo is None:
        valor = valor.replace(tzinfo=UTC)
    return f"{valor.astimezone(FUSO_CUIABA):%d/%m às %H:%M}"


def _dias(dados: dict) -> str:
    dias = dados.get("dias")
    if not isinstance(dias, int) or dias < 1:
        return ""
    return f", {dias} {'dia' if dias == 1 else 'dias'}"


def _de_para(dados: dict) -> str:
    origem, destino = dados.get("departamento_origem"), dados.get("departamento_destino")
    if origem and destino:
        return f" do {origem} para o {destino}"
    if origem:
        return f" do {origem}"
    return ""


def _devolvido(dados: dict, placa: str, codigo: str) -> str:
    origem = dados.get("departamento_origem")
    ao = f" ao {origem}" if origem else ""
    partes = [f"*{placa}* devolvido{ao} (*{codigo}*)."]
    km = dados.get("km_rodados")
    if isinstance(km, int):
        partes.append(f"{km:,} km rodados.".replace(",", "."))
    novos = [p for p in dados.get("problemas_novos") or [] if p]
    if novos:
        rotulo = "Problema novo" if len(novos) == 1 else "Problemas novos"
        lista = "; ".join(novos)
        partes.append(f"{rotulo}: {lista}" + ("" if lista.endswith((".", "?", "!")) else "."))
        destino = dados.get("departamento_destino")
        if destino:
            partes.append(f"Responsável: gestor do {destino}.")
    elif dados.get("problemas_novos") is not None:
        partes.append("Sem problema novo.")
    return " ".join(partes)


def texto_emprestimo_atualizado(dados: dict, papel_destinatario: str | None = None) -> str:
    """Texto curto (até 4 linhas) para quem recebe, pela situação e pelo papel."""
    codigo, placa, situacao = dados["codigo"], dados["placa"], dados["situacao"]
    papel = papel_destinatario or ""

    if papel == "executor" and situacao in ("saida_pendente", "devolucao_pendente"):
        etapa = "saída" if situacao == "saida_pendente" else "devolução"
        return (
            f"Você foi indicado para o checklist de {etapa} do *{placa}* "
            f"(empréstimo *{codigo}*). Abra o app FrotAI: a tarefa está na tela inicial."
        )
    if situacao == "solicitado":
        if papel == "gestor_origem":
            destino = dados.get("departamento_destino")
            quem = f"O {destino} pediu" if destino else "Pediram"
            return (
                f"{quem} emprestado o *{placa}* (empréstimo *{codigo}*{_dias(dados)}). "
                "O Gestor de Frota autoriza."
            )
        return (
            f"Pedido de empréstimo *{codigo}*: *{placa}*{_de_para(dados)}{_dias(dados)}. "
            "Autorize no painel em Empréstimos."
        )
    if situacao == "recusado":
        motivo = dados.get("motivo_recusa")
        if motivo:
            return f"Empréstimo *{codigo}* recusado: {motivo.rstrip('.')}."
        return f"Empréstimo *{codigo}* recusado."
    if situacao == "saida_pendente":
        if papel == "solicitante":
            return (
                f"Empréstimo *{codigo}* autorizado. O *{placa}* sai depois do checklist de "
                "saída, feito pelo setor que empresta."
            )
        return (
            f"Empréstimo *{codigo}* autorizado. Indique alguém para o checklist de saída do "
            f"*{placa}* no painel, em Empréstimos."
        )
    if situacao == "emprestado":
        prevista = _data(dados.get("devolucao_prevista"))
        fim = f" Devolução prevista: {prevista}." if prevista else ""
        if papel == "condutor":
            return f"Você está com o *{placa}* emprestado (*{codigo}*).{fim}"
        destino = dados.get("departamento_destino")
        ao = f" ao {destino}" if destino else ""
        return f"*{placa}* emprestado{ao} (*{codigo}*).{fim}"
    if situacao == "devolucao_pendente":
        return f"Devolução do *{placa}* (*{codigo}*): falta o checklist de devolução."
    if situacao == "devolvido":
        return _devolvido(dados, placa, codigo)
    if situacao == "cancelado":
        return f"Empréstimo *{codigo}* do *{placa}* cancelado."
    legivel = SITUACOES.get(situacao, situacao.replace("_", " "))
    return f"O empréstimo *{codigo}* do veículo *{placa}* está {legivel}."
