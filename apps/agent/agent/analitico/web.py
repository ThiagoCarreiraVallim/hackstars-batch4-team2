"""Canal web do grafo analítico (#105): o mesmo grafo da #101, desenhado em SSE.

- `CanalWeb` implementa o `Canal`: o texto do modelo vai sem formatação (a tela desenha
  markdown), cada artefato vira evento `artifact` (o arquivo é o artefato `file`), e a
  confirmação vira o `__interrupt__` do `updates`, com a pergunta pronta em `texto`.
- `ChatWeb` roda um turno com `astream` e devolve os quadros do contrato (`eventos.py`).
  Thread do checkpointer: `analitico:web:<usuario_id>:<conversa_id>`. O `usuario_id` sai do
  token delegado (`GET /me` da API), nunca do corpo: o id de uma conversa alheia cai numa
  thread vazia. Conversa fria (outro processo, outro dia) continua do checkpoint.
- Cancelamento: o cliente fecha o stream, o Starlette cancela o gerador e o `astream` para
  no meio (nem modelo nem ferramenta seguem).
"""

from __future__ import annotations

import logging
import time
import uuid
from collections.abc import AsyncIterator, Callable
from datetime import date
from typing import Any

import httpx
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.errors import GraphRecursionError
from langgraph.types import Command
from pydantic import BaseModel, ValidationError

from agent.analitico import eventos
from agent.analitico.api import ApiDelegada, ErroApi, PerfilDelegado
from agent.analitico.atendimento import LIMITE_PASSOS, hoje_mt
from agent.analitico.estado import ContextoAnalitico
from agent.analitico.grafo import texto_de
from agent.analitico.qualidade import resposta_confirmacao
from agent.openrouter import avisar_sem_creditos

log = logging.getLogger(__name__)

LIMITE_WEB = 1500
NO_DO_TEXTO = "agente"


class SemIdentidade(Exception):
    """O token delegado não identificou uma pessoa (401 antes do stream)."""


class IdentidadeIndisponivel(Exception):
    """A API não respondeu ao `GET /me` (502 antes do stream)."""


class SemConfirmacaoPendente(Exception):
    """Retomada sem pergunta de confirmação esperando (409 antes do stream)."""


class Sessao(BaseModel):
    """O pedaço do `GET /me` (snake_case) que o chat usa."""

    tipo: str
    usuario_id: str | None = None
    nome: str | None = None
    papel: str | None = None
    filial_id: str | None = None
    departamento_ids: list[str] = []
    delegado: bool | None = None


async def perfil_da_sessao(api: ApiDelegada) -> PerfilDelegado:
    """Quem o token delegado representa, segundo a própria API."""
    try:
        dados = await api.get("/me")
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (401, 403):
            raise SemIdentidade from exc
        raise IdentidadeIndisponivel from exc
    except (httpx.HTTPError, ValueError) as exc:
        raise IdentidadeIndisponivel from exc
    try:
        sessao = Sessao.model_validate(dados)
    except ValidationError as exc:
        raise IdentidadeIndisponivel from exc
    if sessao.tipo != "pessoa" or not sessao.usuario_id or sessao.delegado is not True:
        raise SemIdentidade
    return PerfilDelegado(
        id=sessao.usuario_id,
        nome=sessao.nome,
        papel=sessao.papel,
        filial_id=sessao.filial_id,
        departamento_ids=sessao.departamento_ids,
    )


def thread_web(usuario_id: str, conversa_id: str) -> str:
    """O dono na frente: o checkpointer não conhece dono."""
    return f"analitico:web:{usuario_id}:{conversa_id}"


class CanalWeb:
    nome = "web"

    def __init__(self, limite: int = LIMITE_WEB) -> None:
        self.limite = limite

    def renderizar_resposta(
        self, texto: str, artefatos: list[dict[str, Any]], *, parcial: bool = False
    ) -> str:
        # os artefatos já foram como evento `artifact`; o texto vai como o modelo escreveu
        return texto

    def pedir_confirmacao(self, acoes: list[dict[str, Any]]) -> str:
        resumos = [str(a.get("resumo") or a.get("titulo") or a.get("ferramenta")) for a in acoes]
        if len(resumos) == 1:
            return f"{resumos[0]}. Confirma?"
        return "Confirma estas ações?\n" + "\n".join(f"- {r}" for r in resumos)

    async def enviar_arquivo(self, destino: str, arquivo: dict[str, Any]) -> bool:
        """Na web não há anexo (nem `sendMedia`): o arquivo já foi como evento `artifact`
        `file`, e a tela desenha o link."""
        return False

    def artefato(self, tool_call_id: str, artefato: dict[str, Any]) -> eventos.Evento:
        """Todo formato, `file` inclusive, vai inteiro: a tela desenha o cartão ou o link."""
        return eventos.artifact(tool_call_id, artefato)


def _ms(inicio: float, fim: float | None = None) -> int:
    return round(((fim if fim is not None else time.perf_counter()) - inicio) * 1000)


def _final(mensagens: list[Any]) -> AIMessage | None:
    for m in reversed(mensagens):
        if isinstance(m, AIMessage) and not m.tool_calls and texto_de(m).strip():
            return m
    return None


class ChatWeb:
    def __init__(
        self,
        grafo: Any,
        canal: CanalWeb | None = None,
        *,
        hoje: Callable[[], date] = hoje_mt,
        planejar: bool = False,
        novo_id: Callable[[], str] = lambda: uuid.uuid4().hex,
    ) -> None:
        self.grafo = grafo
        self.canal = canal or CanalWeb()
        self.hoje = hoje
        self.planejar = planejar
        self.novo_id = novo_id

    def config(self, usuario_id: str, conversa_id: str) -> dict[str, Any]:
        return {
            "configurable": {"thread_id": thread_web(usuario_id, conversa_id)},
            "recursion_limit": LIMITE_PASSOS,
        }

    async def entradas(
        self,
        usuario_id: str,
        conversa_id: str,
        mensagem: str | None,
        aprovado: bool | None,
    ) -> list[Any]:
        """O que o grafo recebe neste turno. Botão sim/não = retomada; mensagem com uma
        confirmação esperando = resposta em texto (como no WhatsApp)."""
        snap = await self.grafo.aget_state(self.config(usuario_id, conversa_id))
        pendente = bool(snap.interrupts)
        if aprovado is not None:
            if not pendente:
                raise SemConfirmacaoPendente
            return [Command(resume={"aprovado": aprovado, "mudou_de_assunto": False})]
        texto = (mensagem or "").strip()
        pergunta = {"messages": [HumanMessage(texto, id=f"human-{self.novo_id()}")]}
        if not pendente:
            return [pergunta]
        decisao = resposta_confirmacao(texto)
        retomada = Command(
            resume={"aprovado": decisao is True, "mudou_de_assunto": decisao is None}
        )
        return [retomada, pergunta] if decisao is None else [retomada]

    def contexto(self, api: ApiDelegada, perfil: PerfilDelegado, run_id: str) -> ContextoAnalitico:
        return ContextoAnalitico(
            api=api,
            perfil=perfil,
            id_mensagem=f"web:{run_id}",
            hoje=self.hoje,
            planejar=self.planejar,
            limite=self.canal.limite,
            origem="web",
        )

    async def stream(
        self,
        *,
        api: ApiDelegada,
        perfil: PerfilDelegado,
        conversa_id: str,
        entradas: list[Any],
    ) -> AsyncIterator[str]:
        """Os quadros SSE de um turno, na ordem do contrato. Erro vira evento."""
        run_id = self.novo_id()
        config = self.config(perfil.id, conversa_id)
        ctx = self.contexto(api, perfil, run_id)
        inicio = time.perf_counter()
        primeiro: float | None = None
        interrompido = False
        ferramentas: list[str] = []

        def fim(status: str) -> str:
            return eventos.done(
                status,
                duration_ms=_ms(inicio),
                ttft_ms=None if primeiro is None else _ms(inicio, primeiro),
                ferramentas=ferramentas,
            ).quadro()

        yield eventos.start(conversa_id, run_id).quadro()
        try:
            for entrada in entradas:
                interrompido = False
                async for modo, pacote in self.grafo.astream(
                    entrada,
                    config,
                    context=ctx,
                    stream_mode=["messages", "updates", "custom"],
                ):
                    if modo == "messages":
                        mensagem, meta = pacote
                        if (
                            meta.get("langgraph_node") == NO_DO_TEXTO
                            and isinstance(mensagem, AIMessage)
                            and texto_de(mensagem)
                        ):
                            if primeiro is None:
                                primeiro = time.perf_counter()
                            yield eventos.fragmento(mensagem, NO_DO_TEXTO)
                    elif modo == "custom":
                        validacao = pacote.get("validacao") if isinstance(pacote, dict) else None
                        if isinstance(validacao, dict):
                            yield eventos.validation(
                                bool(validacao.get("ok")), validacao.get("problemas") or []
                            ).quadro()
                    elif modo == "updates" and isinstance(pacote, dict):
                        for quadro in self._de_updates(pacote):
                            yield quadro
                        interrompido = interrompido or bool(pacote.get("__interrupt__"))
                        executadas = pacote.get("ferramentas")
                        if isinstance(executadas, dict):
                            ferramentas += [
                                m.name
                                for m in executadas.get("messages") or []
                                if isinstance(m, ToolMessage) and m.name
                            ]
            if not interrompido:
                final = await self.grafo.aget_state(config)
                resposta = _final((final.values or {}).get("messages") or [])
                if resposta is not None:
                    yield eventos.completas([resposta])
        except GraphRecursionError:
            log.warning("chat web passou do limite de passos run=%s", run_id)
            yield eventos.error(eventos.ERRO_LIMITE, eventos.MSG_ERRO_LIMITE).quadro()
            yield fim("error")
            return
        except ErroApi as exc:
            log.warning("chat web sem api run=%s erro=%s", run_id, type(exc).__name__)
            yield eventos.error(eventos.ERRO_API, eventos.MSG_ERRO_API).quadro()
            yield fim("error")
            return
        except Exception as exc:  # noqa: BLE001 - depois do 200, o erro só cabe como evento
            avisar_sem_creditos(log, exc)
            log.error("chat web falhou run=%s erro=%s", run_id, type(exc).__name__)
            yield eventos.error(eventos.ERRO_INTERNO, eventos.MSG_ERRO_INTERNO).quadro()
            yield fim("error")
            return
        yield fim("interrupted" if interrompido else "completed")

    def _de_updates(self, pacote: dict[str, Any]) -> list[str]:
        quadros: list[str] = []
        planejado = pacote.get("planejar")
        if isinstance(planejado, dict) and planejado.get("plano"):
            quadros.append(eventos.plan(planejado["plano"]).quadro())
        texto = eventos.atualizacoes(pacote, self.canal.pedir_confirmacao)
        if texto is not None:
            quadros.append(texto)
        ferramentas = pacote.get("ferramentas")
        if isinstance(ferramentas, dict):
            for m in ferramentas.get("messages") or []:
                if isinstance(m, ToolMessage) and isinstance(m.artifact, dict):
                    quadros.append(self.canal.artefato(m.tool_call_id, m.artifact).quadro())
        return quadros

    async def historico(self, usuario_id: str, conversa_id: str) -> dict[str, Any]:
        """A conversa como a tela redesenha: falas, artefatos de cada resposta (o mesmo
        `data` do evento `artifact`), a chamada de cada artefato (`chamadas`: id, nome e
        args, para o "Fixar no painel") e a confirmação pendente, se houver."""
        snap = await self.grafo.aget_state(self.config(usuario_id, conversa_id))
        mensagens: list[dict[str, Any]] = []
        artefatos: list[dict[str, Any]] = []
        # a chamada de cada artefato (#107): o "Fixar no painel" do histórico precisa da consulta
        pedidas: dict[str, dict[str, Any]] = {}
        chamadas: list[dict[str, Any]] = []
        for m in (snap.values or {}).get("messages") or []:
            if isinstance(m, HumanMessage):
                artefatos, chamadas = [], []
                mensagens.append({"id": m.id, "papel": "usuario", "texto": texto_de(m)})
            elif isinstance(m, AIMessage) and m.tool_calls:
                for c in m.tool_calls:
                    if c.get("id"):
                        pedidas[c["id"]] = {
                            "id": c["id"],
                            "nome": c["name"],
                            "args": c.get("args") or {},
                        }
            elif isinstance(m, ToolMessage) and isinstance(m.artifact, dict):
                artefatos.append(self.canal.artefato(m.tool_call_id, m.artifact).dados)
                if m.tool_call_id in pedidas:
                    chamadas.append(pedidas[m.tool_call_id])
            elif isinstance(m, AIMessage) and texto_de(m).strip():
                mensagens.append(
                    {
                        "id": m.id,
                        "papel": "assistente",
                        "texto": texto_de(m),
                        "artefatos": artefatos,
                        "chamadas": chamadas,
                    }
                )
                artefatos, chamadas = [], []
        pendente = None
        if snap.interrupts:
            valor = snap.interrupts[0].value or {}
            acoes = valor.get("acoes") or [] if isinstance(valor, dict) else []
            pendente = {
                "id": snap.interrupts[0].id,
                "acoes": acoes,
                "texto": self.canal.pedir_confirmacao(acoes),
            }
        return {"conversa_id": conversa_id, "mensagens": mensagens, "pendente": pendente}
