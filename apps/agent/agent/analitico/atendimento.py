"""Liga o grafo analítico ao atendimento de gestores (#100): é o `ResponderUsuario` de quem
já deu o consentimento.

A cada mensagem: token delegado (15 min, em memória) → `ApiDelegada` no runtime context →
grafo na thread da conversa (`analitico:<canal>:<usuario_id>`, no mesmo checkpointer do
agente) → o canal manda os arquivos do turno (relatório e gráfico, #102) como anexo e desenha
a resposta ou o pedido de confirmação. O anexo sai antes do texto (o texto volta para quem
chamou e é enviado depois); com anexo, o texto leva só o resumo.

Com uma confirmação pendente (o `portao` parou), a mensagem seguinte é a resposta: "sim"
executa a chamada guardada, "não" recusa e qualquer outra coisa recusa e segue como pergunta
nova.

Resumos agendados (#104): "assinar resumo semanal", "parar resumos" e "meus resumos" vão
direto para `/agente/assinaturas` (sem o modelo). O `resumir` roda a pergunta fixa do tipo numa
thread só do envio (`analitico:resumo:<id_evento>`, apagada no fim), só com leituras, e grava o
resumo enviado na conversa da pessoa para ela poder pedir detalhes. O PDF do fechamento mensal
(`gerar_relatorio`, #102) vai como documento para o telefone do pedido antes do texto; se não
sair, o link fica no fim do texto.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage
from langgraph.types import Command

from agent.analitico.api import ApiDelegada, Delegador
from agent.analitico.assinaturas import FERRAMENTA, comando_resumo, gerenciar
from agent.analitico.canal import Canal
from agent.analitico.estado import ContextoAnalitico
from agent.analitico.grafo import texto_de
from agent.analitico.qualidade import resposta_confirmacao
from agent.analitico.resumos import (
    FERRAMENTA_PDF,
    LIMITE_RESUMO,
    Intervalo,
    TipoResumo,
    mensagem,
    pergunta,
)
from agent.analitico.whatsapp import CanalWhatsApp
from agent.backend.modelos import IdentidadeAgente
from agent.contrato import MensagemRecebida
from agent.core.contexto import FUSO_MT
from agent.core.gestores import RespostaUsuario
from agent.openrouter import avisar_sem_creditos

log = logging.getLogger(__name__)

MSG_INSTAVEL = (
    "Não consegui consultar o sistema da frota agora. Tente de novo em alguns minutos ou use o "
    "painel do sistema."
)
LIMITE_PASSOS = 60  # nós por execução (8 voltas de ferramenta cabem com folga)
# vai no histórico da conversa antes do resumo enviado (o modelo entende a pergunta seguinte)
MARCA_RESUMO = "[o sistema enviou o resumo agendado abaixo; a pessoa pode pedir detalhes]"


@dataclass(frozen=True)
class PedidoResumo:
    id_evento: str
    tipo: TipoResumo
    periodo: Intervalo
    anterior: Intervalo | None = None
    # para onde vai o anexo (o PDF do mensal); sem ele, o arquivo vai como link no texto
    telefone: str | None = None


def hoje_mt() -> date:
    return datetime.now(FUSO_MT).date()


def texto_final(mensagens: list[Any]) -> str:
    for m in reversed(mensagens):
        if isinstance(m, AIMessage) and not m.tool_calls:
            return texto_de(m)
    return ""


class ResponderAnalitico:
    def __init__(
        self,
        grafo: Any,
        delegador: Delegador,
        fabrica_api: Callable[[str], ApiDelegada],
        canal: Canal,
        *,
        hoje: Callable[[], date] = hoje_mt,
        planejar: bool = False,
        canal_resumo: Canal | None = None,
        origem: str = "whatsapp",
    ) -> None:
        self.grafo = grafo
        self.delegador = delegador
        self.fabrica_api = fabrica_api
        self.canal = canal
        self.hoje = hoje
        self.planejar = planejar
        # canal no contexto do grafo (prompt e ferramentas locais); a avaliação (#134) usa "web"
        self.origem = origem
        self.canal_resumo = canal_resumo or CanalWhatsApp(limite=LIMITE_RESUMO)

    def config(self, usuario_id: str) -> dict[str, Any]:
        return {
            "configurable": {"thread_id": f"analitico:{self.canal.nome}:{usuario_id}"},
            "recursion_limit": LIMITE_PASSOS,
        }

    async def aguardando(self, identidade: IdentidadeAgente) -> bool:
        """Há uma escrita esperando o sim/não desta pessoa?"""
        if not identidade.usuario_id:
            return False
        snap = await self.grafo.aget_state(self.config(identidade.usuario_id))
        return bool(snap.interrupts)

    async def __call__(
        self, identidade: IdentidadeAgente, msg: MensagemRecebida
    ) -> RespostaUsuario:
        usuario_id = identidade.usuario_id or ""
        try:
            delegacao = await self.delegador.emitir(usuario_id)
        except Exception as exc:
            log.warning("token delegado falhou id=%s erro=%s", msg.id_mensagem, type(exc).__name__)
            return RespostaUsuario(texto=MSG_INSTAVEL)
        api = self.fabrica_api(delegacao.token)
        ctx = ContextoAnalitico(
            api=api,
            perfil=delegacao.perfil,
            id_mensagem=msg.id_mensagem,
            hoje=self.hoje,
            planejar=self.planejar,
            limite=self.canal.limite,
            origem=self.origem,
        )
        config = self.config(usuario_id)
        entrada = {"messages": [HumanMessage(msg.texto.strip() or "(mensagem vazia)")]}
        try:
            snap = await self.grafo.aget_state(config)
            cmd = None if snap.interrupts else comando_resumo(msg.texto)
            if cmd is not None:
                return RespostaUsuario(texto=await gerenciar(api, cmd), ferramentas=[FERRAMENTA])
            if snap.interrupts:
                decisao = resposta_confirmacao(msg.texto)
                retomada = {"aprovado": decisao is True, "mudou_de_assunto": decisao is None}
                await self.grafo.ainvoke(Command(resume=retomada), config, context=ctx)
                if decisao is None:
                    await self.grafo.ainvoke(entrada, config, context=ctx)
            else:
                await self.grafo.ainvoke(entrada, config, context=ctx)
            final = await self.grafo.aget_state(config)
        except Exception as exc:
            avisar_sem_creditos(log, exc)
            log.error("grafo analitico falhou id=%s erro=%s", msg.id_mensagem, type(exc).__name__)
            return RespostaUsuario(texto=MSG_INSTAVEL)
        finally:
            fechar = getattr(api, "aclose", None)
            if fechar is not None:
                await fechar()
        valores = final.values or {}
        usadas = list(dict.fromkeys(valores.get("usadas") or []))
        if final.interrupts:
            acoes = (final.interrupts[0].value or {}).get("acoes") or []
            return RespostaUsuario(texto=self.canal.pedir_confirmacao(acoes), ferramentas=usadas)
        artefatos = [a["artefato"] for a in valores.get("artefatos") or [] if a.get("artefato")]
        arquivos = [a for a in artefatos if a.get("kind") == "file"]
        enviados = [a for a in arquivos if await self.canal.enviar_arquivo(msg.numero, a)]
        if enviados:
            # o arquivo já foi: o texto fica só com o resumo (e o link do que não saiu)
            artefatos = [a for a in arquivos if a not in enviados]
            log.info("arquivos enviados id=%s n=%s", msg.id_mensagem, len(enviados))
        texto = self.canal.renderizar_resposta(
            texto_final(valores.get("messages") or []),
            artefatos,
            parcial=bool(valores.get("parcial")),
        )
        return RespostaUsuario(texto=texto or MSG_INSTAVEL, ferramentas=usadas)

    async def resumir(self, usuario_id: str, pedido: PedidoResumo) -> RespostaUsuario | None:
        """Resumo agendado (#104) pronto para enviar, ou None se não deu para montar."""
        try:
            delegacao = await self.delegador.emitir(usuario_id)
        except Exception as exc:
            log.warning("resumo sem token tipo=%s erro=%s", pedido.tipo, type(exc).__name__)
            return None
        api = self.fabrica_api(delegacao.token)
        canal = self.canal_resumo
        ctx = ContextoAnalitico(
            api=api,
            perfil=delegacao.perfil,
            id_mensagem=pedido.id_evento,
            hoje=self.hoje,
            planejar=self.planejar,
            limite=canal.limite,
            somente_leitura=True,
        )
        thread = f"analitico:resumo:{pedido.id_evento}"
        config = {"configurable": {"thread_id": thread}, "recursion_limit": LIMITE_PASSOS}
        try:
            com_pdf = pedido.tipo == "mensal_diretoria" and FERRAMENTA_PDF in {
                f.nome for f in await api.listar_ferramentas()
            }
            texto = pergunta(pedido.tipo, pedido.periodo, pedido.anterior, com_pdf=com_pdf)
            await self.grafo.ainvoke({"messages": [HumanMessage(texto)]}, config, context=ctx)
            final = await self.grafo.aget_state(config)
        except Exception as exc:
            avisar_sem_creditos(log, exc)
            log.error("resumo falhou tipo=%s erro=%s", pedido.tipo, type(exc).__name__)
            return None
        finally:
            fechar = getattr(api, "aclose", None)
            if fechar is not None:
                await fechar()
            await self._apagar_thread(thread)
        valores = final.values or {}
        artefatos = [a["artefato"] for a in valores.get("artefatos") or [] if a.get("artefato")]
        resposta = texto_final(valores.get("messages") or [])
        outros = [a for a in artefatos if a.get("kind") != "file"]
        if not canal.renderizar_resposta(resposta, outros).strip():
            return None  # antes do anexo: o resumo que não sai não deixa PDF solto
        # o PDF (#102) vai como documento; o que não sair entra como link no fim do texto
        pendentes = [
            a
            for a in artefatos
            if a.get("kind") == "file"
            and not (pedido.telefone and await self.canal.enviar_arquivo(pedido.telefone, a))
        ]
        corpo = canal.renderizar_resposta(resposta, [*outros, *pendentes])
        enviado = mensagem(pedido.tipo, pedido.periodo, corpo)
        await self._lembrar(usuario_id, enviado)
        return RespostaUsuario(
            texto=enviado, ferramentas=list(dict.fromkeys(valores.get("usadas") or []))
        )

    async def _apagar_thread(self, thread: str) -> None:
        checkpointer = getattr(self.grafo, "checkpointer", None)
        apagar = getattr(checkpointer, "adelete_thread", None)
        if apagar is None:
            return
        try:
            await apagar(thread)
        except Exception as exc:  # noqa: BLE001 - sobra uma thread; o resumo já está pronto
            log.warning("thread do resumo ficou erro=%s", type(exc).__name__)

    async def _lembrar(self, usuario_id: str, texto: str) -> None:
        """Grava o resumo na conversa (se não há confirmação pendente nela)."""
        config = self.config(usuario_id)
        try:
            snap = await self.grafo.aget_state(config)
            if snap.interrupts:
                return
            await self.grafo.aupdate_state(
                config,
                {"messages": [HumanMessage(MARCA_RESUMO), AIMessage(texto)]},
                as_node="fechar",
            )
        except Exception as exc:  # noqa: BLE001 - o envio não depende do histórico
            log.warning("resumo fora do historico erro=%s", type(exc).__name__)
