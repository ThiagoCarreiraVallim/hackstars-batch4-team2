"""Contrato SSE do chat web (#105): os construtores de `eventos.py` e um transcript completo.

O transcript (três turnos: plano + ferramenta + resposta, confirmação, falha da API) vai para
`packages/domain/src/__fixtures__/chat-sse.txt`, que o teste do domain valida com os schemas
zod de `assistente.ts`. Mudou o fio: `ATUALIZAR_CONTRATO=1 uv run pytest
tests/test_analitico_eventos.py` regrava o arquivo, e o teste do domain diz se o TypeScript
acompanha.
"""

from __future__ import annotations

import os
import re
from pathlib import Path

import pytest
from langchain_core.messages import AIMessage, RemoveMessage, ToolMessage
from langgraph.types import Interrupt

from agent.analitico import eventos
from agent.analitico.api import ErroApi, ResultadoMcp
from tests.apoio_agente import chamar, modelo
from tests.apoio_analitico import GASTOS, TOKEN, ApiFalsa, chat_web, ler_quadros, turno
from tests.test_analitico_grafo import SEMANA

FIXTURE = Path(__file__).resolve().parents[3] / "packages/domain/src/__fixtures__/chat-sse.txt"


def test_quadro_e_json_compacto_em_portugues():
    assert eventos.quadro("start", {"a": "ção"}) == 'event: start\ndata: {"a":"ção"}\n\n'


def test_serializar_tira_vazios_e_artifact_e_corta_resultado():
    tool = ToolMessage(content="x" * 600, tool_call_id="c1", name="f", artifact=GASTOS, id="t1")
    dados = eventos.serializar(tool)
    assert "artifact" not in dados and dados["content"].endswith("… (+100)")
    assert eventos.serializar(AIMessage(content="oi", id="a1")) == {
        "content": "oi",
        "type": "ai",
        "id": "a1",
    }


def test_updates_poda_hidratar_e_estado_e_desenha_a_confirmacao():
    pacote = {
        "hidratar": {"catalogo": [], "perfil": {"id": "u"}},
        "validar": {"refazer": False},
        "agente": {"messages": [AIMessage(content="ok", id="a1")], "rodadas": 1},
        "__interrupt__": (Interrupt(value={"tipo": "confirmacao", "acoes": [1]}, id="i1"),),
    }
    quadro = eventos.atualizacoes(pacote, lambda acoes: f"{len(acoes)} ação")
    [(nome, dados)] = ler_quadros(quadro or "")
    assert nome == "updates"
    assert dados == {
        "agente": {"messages": [{"content": "ok", "type": "ai", "id": "a1"}]},
        "__interrupt__": [
            {"id": "i1", "value": {"tipo": "confirmacao", "acoes": [1], "texto": "1 ação"}}
        ],
    }
    assert eventos.atualizacoes({"hidratar": {"messages": [AIMessage("x")]}}) is None
    removida = eventos.atualizacoes({"validar": {"messages": [RemoveMessage(id="a1")]}})
    assert ler_quadros(removida or "")[0][1] == {
        "validar": {"messages": [{"type": "remove", "id": "a1"}]}
    }


def test_eventos_proprios():
    assert eventos.start("c", "r").dados == {"conversationId": "c", "runId": "r"}
    assert eventos.plan(["Ler gastos", "Comparar"]).dados == {
        "steps": [
            {"id": "1", "title": "Ler gastos", "status": "pending"},
            {"id": "2", "title": "Comparar", "status": "pending"},
        ]
    }
    assert eventos.artifact("c1", {"kind": "file", "url": "u"}).dados == {
        "toolCallId": "c1",
        "kind": "file",
        "url": "u",
    }
    assert eventos.validation(False, ["R$ 1,00"]).dados == {"ok": False, "issues": ["R$ 1,00"]}
    assert eventos.error("X", "y").dados == {"code": "X", "message": "y"}
    feito = eventos.done("completed", duration_ms=10, ttft_ms=3, ferramentas=["a", "a", "b"])
    assert feito.dados == {
        "status": "completed",
        "durationMs": 10,
        "ttftMs": 3,
        "ferramentas": ["a", "b"],
    }
    assert "ttftMs" not in eventos.done("interrupted", duration_ms=1).dados
    with pytest.raises(ValueError):
        eventos.done("cancelado", duration_ms=1)
    assert eventos.cortar("abc", 5) == "abc"


class ApiSemCatalogo(ApiFalsa):
    async def listar_ferramentas(self):
        raise ErroApi("tools/list: ConnectError")


def normalizar(texto: str) -> str:
    """Ids gerados (mensagens, interrupção) e tempos variam a cada execução."""
    vistos: dict[str, str] = {}

    def trocar(m: re.Match[str]) -> str:
        bruto = m.group(2)
        vistos.setdefault(bruto, f"id-{len(vistos) + 1}")
        return f'{m.group(1)}"{vistos[bruto]}"'

    texto = re.sub(r'("id":)"((?:lc_run--)?[0-9a-f-]{20,})"', trocar, texto)
    texto = re.sub(r'"durationMs":\d+', '"durationMs":42', texto)
    return re.sub(r'"ttftMs":\d+', '"ttftMs":7', texto)


async def transcript() -> str:
    plano = AIMessage(content='{"passos": ["Ler o gasto de outubro", "Comparar com setembro"]}')
    m = modelo(
        plano,
        chamar("gastos_por_periodo", {"de": "2026-10-01", "ate": "2026-10-31"}),
        "Em outubro de 2026, o diesel custou R$ 12.345,67 (12,5% acima de setembro).",
    )
    api = ApiFalsa(
        {"gastos_por_periodo": [ResultadoMcp(texto="Diesel: R$ 12.345,67.", artefato=GASTOS)]}
    )
    partes = [await turno(chat_web(m, planejar=True), api, "quanto gastamos de diesel?")]
    confirma = chat_web(modelo(chamar("aprovar_checklists", {"placas": ["RQX1A23"]})))
    partes.append(await turno(confirma, ApiFalsa(semana=SEMANA), "aprova a RQX1A23"))
    partes.append(await turno(chat_web(modelo("x")), ApiSemCatalogo(), "e agora?"))
    return normalizar("".join(eventos.quadro(n, d) for parte in partes for n, d in parte))


async def test_transcript_bate_com_o_contrato_do_domain():
    texto = await transcript()
    nomes = [n for n, _ in ler_quadros(texto)]
    assert set(nomes) == set(eventos.NOMES)  # todo evento do contrato aparece
    assert TOKEN not in texto
    if os.environ.get("ATUALIZAR_CONTRATO") == "1":
        FIXTURE.write_text(texto, encoding="utf-8")
    assert FIXTURE.read_text(encoding="utf-8") == texto, (
        "o fio mudou: rode com ATUALIZAR_CONTRATO=1 e atualize packages/domain/src/assistente.ts"
    )


async def test_cada_turno_comeca_com_start_e_termina_com_done():
    texto = await transcript()
    turnos: list[list[str]] = []
    for nome, dados in ler_quadros(texto):
        if nome == "start":
            turnos.append([])
        turnos[-1].append(nome if nome != "done" else f"done:{dados['status']}")
    assert [t[-1] for t in turnos] == ["done:completed", "done:interrupted", "done:error"]
    assert turnos[2] == ["start", "error", "done:error"]  # error é terminal
    assert turnos[0].index("plan") < turnos[0].index("artifact") < turnos[0].index("messages")
