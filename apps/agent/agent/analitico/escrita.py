"""Ferramentas de escrita (CONFIRMABLE) do grafo analítico.

O `/mcp` é só de leitura. A única escrita que o agente já fazia, aprovar checklist em
aprovação (#40), vai pela rota REST `POST /checklists/{id}/aprovar` com o token delegado:
a API confere de novo o papel e a filial de quem aprova. A política continua no grafo: a
chamada para no `portao` e só roda depois do "sim" da pessoa.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

import httpx
from pydantic import ValidationError

from agent.analitico.api import ApiDelegada, PerfilDelegado, ResultadoMcp
from agent.backend.modelos import ChecklistSemana, normalizar_placa

PAPEIS_QUE_APROVAM = {"gestor_filial", "gestao_frota"}


@dataclass(frozen=True)
class Escrita:
    nome: str
    titulo: str
    descricao: str
    esquema: dict[str, Any]
    permitida: Callable[[PerfilDelegado], bool]
    descrever: Callable[[dict[str, Any]], str]
    # (api, argumentos, id_mensagem, *, origem="whatsapp" | "web")
    executar: Callable[..., Awaitable[ResultadoMcp]]

    def para_modelo(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.nome,
                "description": self.descricao,
                "parameters": self.esquema,
            },
        }


def _placas(args: dict[str, Any]) -> list[str]:
    brutas = args.get("placas") or []
    if not isinstance(brutas, list):
        return []
    return list(dict.fromkeys(normalizar_placa(str(p)) for p in brutas if str(p).strip()))


def _juntar(itens: list[str]) -> str:
    return itens[0] if len(itens) == 1 else f"{', '.join(itens[:-1])} e {itens[-1]}"


def descrever_aprovacao(args: dict[str, Any]) -> str:
    placas = _placas(args)
    if not placas:
        return "Aprovar todos os checklists em aprovação da sua área (o veículo é liberado na hora)"
    alvo = "o checklist de " + _juntar(placas)
    return f"Aprovar {alvo} (o veículo é liberado na hora)"


async def executar_aprovacao(
    api: ApiDelegada, args: dict[str, Any], id_mensagem: str, *, origem: str = "whatsapp"
):
    try:
        linhas = [ChecklistSemana.model_validate(x) for x in await api.get("/checklists/semana")]
    except (httpx.HTTPError, ValidationError, TypeError) as exc:
        return ResultadoMcp(
            texto=f"[INTERNAL] Não consegui ler os checklists ({type(exc).__name__}). "
            "Nada foi aprovado. Avise a pessoa.",
            erro=True,
            categoria="INTERNAL",
        )
    em_aprovacao = {
        linha.placa: linha
        for linha in linhas
        if linha.status == "em_aprovacao" and linha.checklist_id
    }
    pedidas = _placas(args)
    fora = [p for p in pedidas if p not in em_aprovacao]
    if fora:
        return ResultadoMcp(
            texto=f"[NOT_FOUND] {_juntar(fora)} não tem checklist esperando aprovação na área "
            "desta pessoa. Nada foi aprovado.",
            erro=True,
            categoria="NOT_FOUND",
        )
    escolhidas = [em_aprovacao[p] for p in pedidas] if pedidas else list(em_aprovacao.values())
    if not escolhidas:
        return ResultadoMcp(texto="Não há checklist esperando aprovação. Nada foi gravado.")
    aprovados, repetidos, negados = [], [], []
    for i, linha in enumerate(escolhidas):
        corpo = {"origem": origem, "id_mensagem": f"{id_mensagem}:{i}"}
        try:
            await api.post(f"/checklists/{linha.checklist_id}/aprovar", corpo)
            aprovados.append(linha.placa)
        except httpx.HTTPStatusError as exc:
            codigo = exc.response.status_code
            (repetidos if codigo == 409 else negados).append(linha.placa)
    partes = []
    if aprovados:
        partes.append(f"Aprovado: {_juntar(aprovados)}. Liberado na hora.")
    if repetidos:
        partes.append(f"{_juntar(repetidos)} já tinha sido aprovado.")
    if negados:
        partes.append(f"Sem permissão para aprovar {_juntar(negados)}.")
    return ResultadoMcp(texto=" ".join(partes), erro=not aprovados and bool(negados))


APROVAR_CHECKLISTS = Escrita(
    nome="aprovar_checklists",
    titulo="Aprovar checklist",
    descricao=(
        "Aprova os checklists semanais em aprovação (entregues fora do prazo), o que libera o "
        "veículo na hora. Sem placas = todos da área da pessoa. A pessoa confirma antes de "
        "gravar: chame direto, sem pedir confirmação no texto."
    ),
    esquema={
        "type": "object",
        "properties": {
            "placas": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Placas a aprovar; vazio = todos em aprovação da área",
            }
        },
    },
    permitida=lambda perfil: perfil.papel in PAPEIS_QUE_APROVAM,
    descrever=descrever_aprovacao,
    executar=executar_aprovacao,
)

ESCRITAS: tuple[Escrita, ...] = (APROVAR_CHECKLISTS,)
