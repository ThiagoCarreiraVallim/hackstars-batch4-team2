"""Gerenciar os resumos agendados pelo WhatsApp (#104): "assinar resumo semanal", "parar
resumos" e "meus resumos".

Fala com `GET` e `PUT /agente/assinaturas` da API com o token delegado da pessoa (a mesma
rota da tela Minha conta), então a API confere o papel e audita com o canal `whatsapp`.
"""

from __future__ import annotations

import logging
import re
import unicodedata
from dataclasses import dataclass
from typing import Any, Literal

import httpx
from pydantic import BaseModel, ValidationError

from agent.analitico.api import ApiDelegada

log = logging.getLogger(__name__)

ROTA = "/agente/assinaturas"
FERRAMENTA = "assinaturas_resumo"  # nome que vai para a auditoria agente.pergunta

_TIPO_POR_PALAVRA = {
    "semanal": "semanal_filial",
    "da semana": "semanal_filial",
    "mensal": "mensal_diretoria",
    "do mes": "mensal_diretoria",
    "diario": "diario_bloqueios",
    "do dia": "diario_bloqueios",
    "de bloqueios": "diario_bloqueios",
    "dos bloqueios": "diario_bloqueios",
}
_PALAVRAS = "|".join(sorted(_TIPO_POR_PALAVRA, key=len, reverse=True))
_ASSINAR = re.compile(
    rf"^(?:assinar|ativar|ligar|quero|receber)(?: o| os)? resumos? ({_PALAVRAS})$"
)
_PARAR = re.compile(
    rf"^(?:parar|cancelar|desativar|desligar|sair)(?: de| do| dos| o| os)? resumos?"
    rf"(?: ({_PALAVRAS}))?$"
)
_LISTAR = re.compile(r"^(?:meus|ver|quais)(?: os)? resumos$")

Acao = Literal["assinar", "parar", "listar"]


@dataclass(frozen=True)
class ComandoResumo:
    acao: Acao
    # None em "parar resumos" = todos
    tipo: str | None = None


def _normalizar(texto: str) -> str:
    sem = unicodedata.normalize("NFD", texto.strip().casefold())
    limpo = re.sub(r"[^a-z ]", " ", "".join(c for c in sem if not unicodedata.combining(c)))
    return " ".join(limpo.split())


def comando_resumo(texto: str) -> ComandoResumo | None:
    """O texto é um comando de resumo? (sem acento, maiúsculas e pontuação)"""
    t = _normalizar(texto)
    if achado := _ASSINAR.match(t):
        return ComandoResumo("assinar", _TIPO_POR_PALAVRA[achado.group(1)])
    if achado := _PARAR.match(t):
        palavra = achado.group(1)
        return ComandoResumo("parar", _TIPO_POR_PALAVRA[palavra] if palavra else None)
    if _LISTAR.match(t):
        return ComandoResumo("listar")
    return None


class Assinatura(BaseModel):
    tipo: str
    titulo: str
    ativo: bool
    agenda: str
    disponivel: bool = True


class WhatsappStatus(BaseModel):
    telefone: bool = True
    consentimento: bool = True


class Assinaturas(BaseModel):
    whatsapp: WhatsappStatus
    assinaturas: list[Assinatura]


MSG_INDISPONIVEL = "Esse resumo não está disponível para o seu perfil."
MSG_FALHA = "Não consegui mudar seus resumos agora. Tente de novo ou use a tela Minha conta."
MSG_NENHUM_ATIVO = "Você não tem resumos ativos."
DICA_ASSINAR = "Para assinar, envie *assinar resumo {palavra}*."
PALAVRA = {
    "semanal_filial": "semanal",
    "mensal_diretoria": "mensal",
    "diario_bloqueios": "diário",
}


def _dica(lista: Assinaturas) -> str:
    opcoes = [PALAVRA[a.tipo] for a in lista.assinaturas if a.disponivel and a.tipo in PALAVRA]
    return DICA_ASSINAR.format(palavra=" ou ".join(opcoes)) if opcoes else ""


def _listar(lista: Assinaturas) -> str:
    ativos = [a for a in lista.assinaturas if a.ativo]
    if not lista.assinaturas:
        return "Seu perfil não tem resumos para assinar por aqui."
    linhas = ["*Seus resumos no WhatsApp*"]
    linhas += [
        f"• {a.titulo}: {'ativo, ' + a.agenda.lower() if a.ativo else 'desligado'}"
        for a in lista.assinaturas
    ]
    linhas.append("")
    linhas.append("Para parar, envie *parar resumos*." if ativos else _dica(lista))
    return "\n".join(linhas).strip()


async def gerenciar(api: ApiDelegada, cmd: ComandoResumo) -> str:
    """Executa o comando e devolve o texto para a pessoa. Nunca levanta exceção."""
    try:
        atual = Assinaturas.model_validate(await api.get(ROTA))
        if cmd.acao == "listar":
            return _listar(atual)
        if cmd.acao == "parar":
            alvo = [
                a for a in atual.assinaturas if a.ativo and (cmd.tipo is None or a.tipo == cmd.tipo)
            ]
            if not alvo:
                return MSG_NENHUM_ATIVO
            corpo: dict[str, Any] = {"itens": [{"tipo": a.tipo, "ativo": False} for a in alvo]}
            await api.put(ROTA, corpo)
            nomes = ", ".join(a.titulo.lower() for a in alvo)
            return f"Pronto, parei: {nomes}. {_dica(atual)}".strip()
        novo = Assinaturas.model_validate(
            await api.put(ROTA, {"itens": [{"tipo": cmd.tipo, "ativo": True}]})
        )
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 403:
            return MSG_INDISPONIVEL
        log.warning("assinaturas falharam status=%s", exc.response.status_code)
        return MSG_FALHA
    except (httpx.HTTPError, ValidationError, ValueError) as exc:
        log.warning("assinaturas falharam erro=%s", type(exc).__name__)
        return MSG_FALHA
    a = next((x for x in novo.assinaturas if x.tipo == cmd.tipo), None)
    if a is None or not a.ativo:
        return MSG_FALHA
    return (
        f"Pronto, você vai receber o *{a.titulo.lower()}*: {a.agenda.lower()}.\n"
        "Para parar, envie *parar resumos*."
    )
