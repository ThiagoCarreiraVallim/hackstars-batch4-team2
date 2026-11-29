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
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from datetime import date, datetime
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage
from langgraph.types import Command

from agent.analitico.api import ApiDelegada, Delegador
from agent.analitico.canal import Canal
from agent.analitico.estado import ContextoAnalitico
from agent.analitico.grafo import texto_de
from agent.analitico.qualidade import resposta_confirmacao
from agent.backend.modelos import IdentidadeAgente
from agent.contrato import MensagemRecebida
from agent.core.contexto import FUSO_MT
from agent.core.gestores import RespostaUsuario

log = logging.getLogger(__name__)

MSG_INSTAVEL = (
    "Não consegui consultar o sistema da frota agora. Tente de novo em alguns minutos ou use o "
    "painel do sistema."
)
LIMITE_PASSOS = 60  # nós por execução (8 voltas de ferramenta cabem com folga)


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
    ) -> None:
        self.grafo = grafo
        self.delegador = delegador
        self.fabrica_api = fabrica_api
        self.canal = canal
        self.hoje = hoje
        self.planejar = planejar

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
        )
        config = self.config(usuario_id)
        pergunta = {"messages": [HumanMessage(msg.texto.strip() or "(mensagem vazia)")]}
        try:
            snap = await self.grafo.aget_state(config)
            if snap.interrupts:
                decisao = resposta_confirmacao(msg.texto)
                retomada = {"aprovado": decisao is True, "mudou_de_assunto": decisao is None}
                await self.grafo.ainvoke(Command(resume=retomada), config, context=ctx)
                if decisao is None:
                    await self.grafo.ainvoke(pergunta, config, context=ctx)
            else:
                await self.grafo.ainvoke(pergunta, config, context=ctx)
            final = await self.grafo.aget_state(config)
        except Exception as exc:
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
