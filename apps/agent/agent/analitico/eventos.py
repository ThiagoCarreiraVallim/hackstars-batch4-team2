"""Contrato SSE do chat web (#105): `POST /chat` do agente, repassado pela API em
`POST /assistente/chat`. O mesmo contrato está em TypeScript em
`packages/domain/src/assistente.ts` (a tela da #106 lê de lá); mudou aqui, muda lá. O teste de
contrato (`tests/test_analitico_eventos.py`) grava um turno inteiro em
`packages/domain/src/__fixtures__/chat-sse.txt`, e o teste do domain valida esse arquivo com os
schemas zod.

Cada quadro é `event: <nome>\\ndata: <json>\\n\\n`. Três modos são os nativos do LangGraph, com o
`data` cru do modo de stream (o `useLangGraphRuntime` do assistant-ui lê sem tradutor):

    event: messages
    data: [{"type":"AIMessageChunk","content":"Em outubro ","id":"…"},{"langgraph_node":"agente"}]

    event: updates
    data: {"agente":{"messages":[{"type":"ai","content":"","tool_calls":[…]}]}}

    event: updates
    data: {"__interrupt__":[{"id":"…","value":{"tipo":"confirmacao","acoes":[…],"texto":"…"}}]}

    event: messages/complete
    data: [{"type":"ai","content":"Em outubro, o diesel custou R$ 12.345,67.","id":"…"}]

Os eventos próprios (o LangGraph não tem equivalente):

    event: start       {"conversationId": "…", "runId": "…"}
    event: plan        {"steps": [{"id": "1", "title": "…", "status": "pending"}]}
    event: artifact    {"toolCallId": "call-1", "kind": "metric", …}   (artefatos.ts)
    event: validation  {"ok": false, "issues": ["R$ 99,00"]}
    event: error       {"code": "API_INDISPONIVEL", "message": "…"}
    event: done        {"status": "completed" | "interrupted" | "error",
                        "durationMs": 4180, "ttftMs": 950, "ferramentas": ["gastos_por_periodo"]}

Regras do fio:

- `messages` leva só o texto do nó `agente` (o JSON do planejador não aparece).
- `updates` leva só `messages` e `__interrupt__`: o resto do estado (contadores, decisões,
  catálogo) fica no grafo. O nó `hidratar` nunca passa. O `artifact` da `ToolMessage` sai
  dela e vai no evento `artifact`; o conteúdo da `ToolMessage` vai cortado em 500 caracteres.
- A resposta reprovada pelo `validar` sai como `RemoveMessage` (`"type":"remove"`) no
  `updates`; o `messages/complete` traz a resposta final lida do estado.
- `done` é sempre o último evento; `error` é terminal (depois dele só `done` com
  `status: "error"`).
- Nada do que sai daqui leva o token delegado: ele mora no runtime context, nunca no estado.

Erro antes do primeiro byte (token, corpo, retomada sem confirmação pendente) é status HTTP
com JSON `{"detail": "…"}`; depois que o stream abriu, só cabe como evento `error`.
"""

from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from langchain_core.messages import BaseMessage, ToolMessage

NOMES = (
    "start",
    "messages",
    "updates",
    "messages/complete",
    "plan",
    "artifact",
    "validation",
    "error",
    "done",
)
STATUS_DONE = ("completed", "interrupted", "error")
MAX_RESULTADO_NO_EVENTO = 500

# códigos do evento `error`
ERRO_INTERNO = "AGENTE_INTERNO"
ERRO_API = "API_INDISPONIVEL"
ERRO_LIMITE = "LIMITE_DE_PASSOS"
MSG_ERRO_INTERNO = "Tive um problema para responder agora. Tente de novo em alguns minutos."
MSG_ERRO_API = "Não consegui consultar o sistema da frota agora. Tente de novo em alguns minutos."
MSG_ERRO_LIMITE = (
    "Precisei de mais consultas do que consigo fazer de uma vez. Divida o pedido em partes."
)


@dataclass(frozen=True)
class Evento:
    """Um evento próprio: `nome` é a linha `event:`, `dados` vira o JSON."""

    nome: str
    dados: dict[str, Any]

    def quadro(self) -> str:
        return quadro(self.nome, self.dados)


def quadro(nome: str, dados: object) -> str:
    """Um quadro SSE. `ensure_ascii=False`: o texto é português e escapar acento triplica o
    tamanho de cada token."""
    corpo = json.dumps(dados, ensure_ascii=False, separators=(",", ":"), default=str)
    return f"event: {nome}\ndata: {corpo}\n\n"


def cortar(texto: str, limite: int = MAX_RESULTADO_NO_EVENTO) -> str:
    """Corte visível: texto cortado em silêncio parece completo."""
    if len(texto) <= limite:
        return texto
    return f"{texto[:limite]}… (+{len(texto) - limite})"


def serializar(mensagem: BaseMessage) -> dict[str, Any]:
    """A mensagem do LangChain como vai no fio, sem campos vazios e sem o `artifact`."""
    bruto = mensagem.model_dump()
    bruto.pop("artifact", None)
    dados = {k: v for k, v in bruto.items() if v not in (None, "", [], {})}
    if isinstance(mensagem, ToolMessage) and isinstance(dados.get("content"), str):
        dados["content"] = cortar(dados["content"])
    return dados


def fragmento(mensagem: BaseMessage, no: str) -> str:
    """Modo `messages`: `[mensagem, metadados]`."""
    return quadro("messages", [serializar(mensagem), {"langgraph_node": no}])


def atualizacoes(pacote: Mapping[str, Any], texto_confirmacao: Any = None) -> str | None:
    """Modo `updates` podado ao que a tela usa, ou None se nada sobrou.

    `texto_confirmacao(acoes) -> str` é o canal desenhando a pergunta do portão.
    """
    podado: dict[str, Any] = {}
    for no, conteudo in pacote.items():
        if no == "hidratar":
            continue
        if no == "__interrupt__":
            itens = []
            for item in conteudo or ():
                valor = getattr(item, "value", item)
                if isinstance(valor, dict) and texto_confirmacao is not None:
                    valor = {**valor, "texto": texto_confirmacao(valor.get("acoes") or [])}
                itens.append({"id": getattr(item, "id", None), "value": valor})
            podado[no] = itens
            continue
        if isinstance(conteudo, dict) and conteudo.get("messages"):
            mensagens = [serializar(m) for m in conteudo["messages"] if isinstance(m, BaseMessage)]
            if mensagens:
                podado[no] = {"messages": mensagens}
    return quadro("updates", podado) if podado else None


def completas(mensagens: Iterable[BaseMessage]) -> str:
    """Modo `messages/complete`: a resposta final, lida do estado (não dos fragmentos)."""
    return quadro("messages/complete", [serializar(m) for m in mensagens])


def start(conversa_id: str, run_id: str) -> Evento:
    return Evento("start", {"conversationId": conversa_id, "runId": run_id})


def plan(passos: Iterable[str], status: str = "pending") -> Evento:
    return Evento(
        "plan",
        {"steps": [{"id": str(i), "title": p, "status": status} for i, p in enumerate(passos, 1)]},
    )


def artifact(tool_call_id: str, artefato: Mapping[str, Any]) -> Evento:
    """O artefato tipado pendurado no cartão da chamada (`toolCallId`): uma volta pode ter
    duas chamadas da mesma ferramenta."""
    return Evento("artifact", {"toolCallId": tool_call_id, **artefato})


def validation(ok: bool, problemas: Iterable[str]) -> Evento:
    return Evento("validation", {"ok": ok, "issues": list(problemas)})


def error(code: str, message: str) -> Evento:
    return Evento("error", {"code": code, "message": message})


def done(
    status: str,
    *,
    duration_ms: int,
    ttft_ms: int | None = None,
    ferramentas: Iterable[str] = (),
) -> Evento:
    """Fim do turno. `ttftMs` = até o primeiro texto visível (ausente se nada apareceu)."""
    if status not in STATUS_DONE:
        raise ValueError(f"status desconhecido: {status}")
    dados: dict[str, Any] = {"status": status, "durationMs": duration_ms}
    if ttft_ms is not None:
        dados["ttftMs"] = ttft_ms
    dados["ferramentas"] = list(dict.fromkeys(ferramentas))
    return Evento("done", dados)


__all__ = [
    "NOMES",
    "STATUS_DONE",
    "Evento",
    "artifact",
    "atualizacoes",
    "completas",
    "cortar",
    "done",
    "error",
    "fragmento",
    "plan",
    "quadro",
    "serializar",
    "start",
    "validation",
]
