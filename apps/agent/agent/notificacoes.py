"""Avisos ativos pelo WhatsApp: POST /notificacoes (contrato C1, chamado pela API).

O app valida o pedido, reserva cada `id_evento` (idempotência) e responde 200; o envio roda
em background: confere a pessoa e o veículo no backend, monta o texto fixo pelo tipo, envia
pela Evolution e grava no histórico do número. LGPD: o log leva só a posição no lote, o tipo
e a classe do erro; nunca `id_evento`, telefone, nome ou texto.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from typing import TYPE_CHECKING, Annotated, Literal

from pydantic import AwareDatetime, BaseModel, Field, field_validator

from agent.backend.modelos import PLACA_REGEX, Pessoa, Veiculo, normalizar_placa
from agent.notificacoes_registro import RegistroNotificacoes
from agent.notificacoes_texto import eh_gestor, texto_aviso
from agent.whatsapp.processamento import ClienteWhatsApp, dividir_texto

if TYPE_CHECKING:
    from agent.core import Agente

log = logging.getLogger(__name__)

TiposChecklist = Literal[
    "checklist_lembrete", "checklist_bloqueio", "checklist_em_aprovacao", "checklist_liberado"
]


def _placa(v: str) -> str:
    v = normalizar_placa(v)
    if not PLACA_REGEX.match(v):
        raise ValueError("placa inválida")
    return v


class _ComPlaca(BaseModel):
    placa: str

    @field_validator("placa")
    @classmethod
    def _validar_placa(cls, v: str) -> str:
        return _placa(v)


class DadosChecklist(_ComPlaca):
    prazo: AwareDatetime
    aprovacao_ate: AwareDatetime | None = None


class DadosChamado(BaseModel):
    protocolo: str = Field(min_length=1, max_length=60)
    status: str = Field(min_length=1, max_length=60)
    responsavel: str | None = Field(default=None, max_length=120)


class DadosEmprestimo(_ComPlaca):
    codigo: str = Field(min_length=1, max_length=60)
    situacao: str = Field(min_length=1, max_length=60)
    # opcionais do F01 (#45): o texto encurta sem eles
    departamento_origem: str | None = Field(default=None, max_length=120)
    departamento_destino: str | None = Field(default=None, max_length=120)
    dias: int | None = Field(default=None, ge=1, le=365)
    motivo: str | None = Field(default=None, max_length=500)
    motivo_recusa: str | None = Field(default=None, max_length=500)
    devolucao_prevista: AwareDatetime | None = None
    km_rodados: int | None = Field(default=None, ge=0)
    problemas_novos: list[Annotated[str, Field(max_length=200)]] | None = Field(
        default=None, max_length=50
    )
    papel_destinatario: str | None = Field(default=None, max_length=40)


class DadosFotoReprovada(_ComPlaca):
    checklist_id: str = Field(min_length=1, max_length=100)
    posicoes: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(
        min_length=1, max_length=7
    )
    motivo: str | None = Field(default=None, max_length=200)


class _Item(BaseModel):
    # a API monta `tipo:chave:pessoa`; a foto reprovada junta os ids das fotos com vírgula
    id_evento: str = Field(min_length=1, max_length=500, pattern=r"^[A-Za-z0-9:_\-.,]+$")
    # uuid na API; o mock usa ids curtos (p-joao)
    pessoa_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_\-]+$")
    telefone: str = Field(pattern=r"^\+?\d{10,15}$", description="E.164")

    @field_validator("telefone")
    @classmethod
    def _so_digitos(cls, v: str) -> str:
        return v.lstrip("+")


class ItemChecklist(_Item):
    tipo: TiposChecklist
    dados: DadosChecklist


class ItemChamado(_Item):
    tipo: Literal["chamado_atualizado"]
    dados: DadosChamado


class ItemEmprestimo(_Item):
    tipo: Literal["emprestimo_atualizado"]
    dados: DadosEmprestimo


class ItemFotoReprovada(_Item):
    tipo: Literal["checklist_foto_reprovada"]
    dados: DadosFotoReprovada


class DadosChecklistRecusado(_ComPlaca):
    checklist_id: str = Field(min_length=1, max_length=100)
    motivo: str = Field(min_length=5, max_length=500)


class ItemChecklistRecusado(_Item):
    tipo: Literal["checklist_recusado"]
    dados: DadosChecklistRecusado


ItemNotificacao = Annotated[
    ItemChecklist | ItemChamado | ItemEmprestimo | ItemFotoReprovada | ItemChecklistRecusado,
    Field(discriminator="tipo"),
]


class PedidoNotificacoes(BaseModel):
    itens: list[ItemNotificacao] = Field(min_length=1, max_length=1000)


ProcessarNotificacoes = Callable[
    [list[ItemNotificacao], ClienteWhatsApp, RegistroNotificacoes], Awaitable[None]
]


def pode_receber_aviso(pessoa: Pessoa, veiculo: Veiculo) -> bool:
    """Gestor de filial só recebe aviso de veículo da filial e dos departamentos dele (o
    protótipo avisava todos os gestores da filial). Condutores: a API já escolheu."""
    if pessoa.papel in ("gestao_frota", "diretoria"):
        return True
    if pessoa.papel != "gestor_filial":
        return True
    if veiculo.filial_id != pessoa.filial_id:
        return False
    if not pessoa.departamento_ids:
        return True
    return (
        veiculo.departamento_id is not None and veiculo.departamento_id in pessoa.departamento_ids
    )


async def _destinatario(item: ItemNotificacao, agente: Agente) -> tuple[Pessoa | None, str]:
    """Pessoa que pode receber o aviso, ou None e o motivo (para o log, sem dado pessoal)."""
    pessoa = await agente.backend.pessoa_por_telefone(item.telefone)
    if pessoa is None or not pessoa.ativo or pessoa.id != item.pessoa_id:
        return None, "sem_cadastro"
    if isinstance(item, ItemFotoReprovada) and eh_gestor(pessoa):
        return None, "foto_para_gestor"
    placa = getattr(item.dados, "placa", None)
    if placa is not None:
        veiculo = await agente.backend.veiculo_por_placa(placa)
        if veiculo is None:
            return None, "sem_veiculo"
        # empréstimo: o veículo é de outro setor por definição; a API já escolheu quem recebe
        if not isinstance(item, ItemEmprestimo) and not pode_receber_aviso(pessoa, veiculo):
            return None, "fora_do_escopo"
    return pessoa, ""


async def processar_notificacoes(
    itens: list[ItemNotificacao],
    cliente: ClienteWhatsApp,
    registro: RegistroNotificacoes,
    obter_agente: Callable[[], Awaitable[Agente]],
) -> None:
    """Roda em background. Nunca levanta exceção: falha em um item não para o lote.
    Os itens já chegam reservados no registro."""
    try:
        agente = await obter_agente()
    except Exception as exc:
        log.error("avisos sem agente erro=%s", type(exc).__name__)
        for item in itens:
            await _liberar(registro, item)
        return
    enviados = 0
    for posicao, item in enumerate(itens):
        try:
            pessoa, motivo = await _destinatario(item, agente)
            if pessoa is None:
                # reserva mantida: reenviar o mesmo evento não muda o resultado
                log.info("aviso ignorado item=%s tipo=%s motivo=%s", posicao, item.tipo, motivo)
                continue
            texto = texto_aviso(item.tipo, item.dados.model_dump(), pessoa)
            for parte in dividir_texto(texto):
                await cliente.enviar_texto(item.telefone, parte)
        except Exception as exc:
            log.error(
                "aviso falhou item=%s tipo=%s erro=%s", posicao, item.tipo, type(exc).__name__
            )
            await _liberar(registro, item)
            continue
        enviados += 1
        try:
            await registro.marcar_enviada(item.id_evento)
            await agente.registrar_aviso(pessoa.telefone, texto)
        except Exception as exc:
            log.error(
                "aviso sem registro item=%s tipo=%s erro=%s", posicao, item.tipo, type(exc).__name__
            )
    log.info("avisos enviados=%s total=%s", enviados, len(itens))


async def _liberar(registro: RegistroNotificacoes, item: ItemNotificacao) -> None:
    try:
        await registro.liberar(item.id_evento)
    except Exception as exc:
        log.error("aviso sem liberar tipo=%s erro=%s", item.tipo, type(exc).__name__)
