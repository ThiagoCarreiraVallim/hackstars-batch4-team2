"""Grafo analítico genérico (#101), para quem não é condutor. Não sabe qual é o canal.

    START → hidratar → [planejar] → agente ⇄ ferramentas
              agente ├─ ferramenta falhou ──→ refletir → agente
                     ├─ passou do teto ────→ orcamento → agente | fechar
                     ├─ sem ferramenta ────→ validar → agente | fechar → END
                     └─ escrita pedida ────→ portao (interrupt) → ferramentas | agente

- hidratar: zera o que é do turno; carrega perfil, catálogo (`tools/list` com o token
  delegado) e a data de hoje em Cuiabá.
- planejar: só com `AGENTE_PLANEJADOR=1`; 2 a 5 passos num JSON por texto.
- agente: o modelo com o catálogo; conta as voltas que pedem ferramenta.
- ferramentas: leituras em paralelo pelo `/mcp`; escritas só com decisão "sim"; as locais
  (`montar_grafico`, #134) rodam no agente depois das leituras, copiando os números de um
  cartão da conversa. O artefato
  (`structuredContent`) vai para o estado e para o `ToolMessage.artifact`; o modelo lê só o
  texto curto.
- refletir: depois de erro corrigível, uma dica de correção (no máximo 2 por turno).
- validar: toda quantia e percentual da resposta precisa existir num artefato do turno.
  Senão, volta uma vez ao agente com a lista do que não bateu.
- orcamento: passou de 8 voltas de ferramenta; uma volta sem ferramentas para o resumo
  parcial (o canal pergunta "quer que eu continue?").
- portao: para as escritas (CONFIRMABLE). Só lê o estado antes do `interrupt()`, então
  reexecutar na retomada é seguro; a retomada executa a chamada guardada no checkpoint. A
  escrita com `preparar` (ex.: `fixar_no_painel`, que acha a consulta do cartão no histórico)
  mostra e grava os argumentos completos; se não der para preparar, vira erro para o modelo
  sem passar pelo portão.
- fechar: garante resposta em texto.
"""

from __future__ import annotations

import asyncio
from collections.abc import Sequence
from datetime import date
from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import (
    AIMessage,
    AnyMessage,
    BaseMessage,
    HumanMessage,
    RemoveMessage,
    SystemMessage,
    ToolMessage,
    trim_messages,
)
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import interrupt

from agent.analitico import graficos, planejador
from agent.analitico.api import ResultadoMcp
from agent.analitico.artefatos import normalizar, quantias_do_artefato
from agent.analitico.escrita import ESCRITAS, NaoPreparada
from agent.analitico.estado import ContextoAnalitico, Estado, estado_do_turno
from agent.analitico.politica import (
    LOCAIS,
    escrita,
    montar_catalogo,
    nomes_por_tipo,
    titulos,
)
from agent.analitico.prompt import prompt_sistema
from agent.analitico.qualidade import (
    CORRIGIVEIS,
    MAX_REVALIDACOES,
    MAX_TENTATIVAS,
    afirmativo,
    nao_conferem,
    problemas_de_forma,
    reflexao_da_validacao,
    reflexao_do_erro,
)

MAX_VOLTAS = 8
MAX_POR_VOLTA = 6
MAX_MENSAGENS = 30
MAX_REFLEXOES = 3

RECUSADA = "A pessoa respondeu não. Nada foi gravado."
MUDOU_DE_ASSUNTO = "A pessoa mudou de assunto antes de confirmar. Nada foi gravado."
NAO_EXECUTADA = "Não executada: o limite de consultas desta pergunta acabou."
SEM_RESPOSTA = (
    "Consultei o sistema, mas não consegui montar a resposta. Pode perguntar de outro jeito?"
)
LIMITE_DE_PASSOS = (
    "Precisei de mais consultas do que consigo fazer numa mensagem só. "
    "Divida o pedido em partes menores."
)
NAO_GRAVEI = "Tudo bem, não gravei nada."


def texto_de(m: BaseMessage) -> str:
    if isinstance(m.content, str):
        return m.content
    return "".join(
        str(b.get("text", "")) if isinstance(b, dict) else str(b) for b in m.content
    ).strip()


def ultima_ai(mensagens: Sequence[AnyMessage]) -> tuple[int, AIMessage] | None:
    for i in range(len(mensagens) - 1, -1, -1):
        if isinstance(mensagens[i], AIMessage):
            return i, mensagens[i]
    return None


def chamadas(m: AIMessage) -> list[dict[str, Any]]:
    """Válidas e de JSON torto: as duas precisam de resposta, senão o provedor recusa."""
    validas = [
        {"id": c["id"], "name": c["name"], "args": c.get("args") or {}, "erro": None}
        for c in m.tool_calls
        if c.get("id")
    ]
    invalidas = [
        {
            "id": c["id"],
            "name": c.get("name") or "",
            "args": {},
            "erro": c.get("error") or "Argumentos inválidos.",
        }
        for c in m.invalid_tool_calls
        if c.get("id")
    ]
    return [*validas, *invalidas]


def _respondidas(mensagens: Sequence[AnyMessage], desde: int) -> set[str]:
    return {m.tool_call_id for m in mensagens[desde + 1 :] if isinstance(m, ToolMessage)}


def pendentes(state: Estado) -> list[dict[str, Any]]:
    """Chamadas da última volta do modelo ainda sem resultado."""
    mensagens = state.get("messages") or []
    achada = ultima_ai(mensagens)
    if achada is None:
        return []
    i, pedido = achada
    feitas = _respondidas(mensagens, i)
    return [c for c in chamadas(pedido) if c["id"] not in feitas]


def do_turno(mensagens: Sequence[AnyMessage]) -> list[AnyMessage]:
    for i in range(len(mensagens) - 1, -1, -1):
        if isinstance(mensagens[i], HumanMessage):
            return list(mensagens[i:])
    return list(mensagens)


def _resposta(c: dict[str, Any], r: ResultadoMcp) -> ToolMessage:
    return ToolMessage(
        content=r.texto,
        tool_call_id=c["id"],
        name=c["name"],
        status="error" if r.erro else "success",
        artifact=normalizar(r.artefato),
    )


def _erro(texto: str, categoria: str = "INVALID_INPUT") -> ResultadoMcp:
    return ResultadoMcp(texto=f"[{categoria}] {texto}", erro=True, categoria=categoria)


def preparar(c: dict[str, Any], mensagens: Sequence[AnyMessage]) -> tuple[dict[str, Any], Any]:
    """Argumentos completos da escrita e o erro (ResultadoMcp) se não der para seguir."""
    e = escrita(c["name"])
    if e is None or e.preparar is None:
        return c["args"], None
    try:
        return e.preparar(c["args"], mensagens), None
    except NaoPreparada as exc:
        return c["args"], _erro(str(exc), exc.categoria)


def confirmaveis_pendentes(state: Estado) -> list[dict[str, Any]]:
    confirmaveis = nomes_por_tipo(state.get("catalogo") or [], "confirmavel")
    decisoes = state.get("decisoes") or {}
    mensagens = state.get("messages") or []
    return [
        c
        for c in pendentes(state)
        if c["erro"] is None
        and c["name"] in confirmaveis
        and c["id"] not in decisoes
        and preparar(c, mensagens)[1] is None
    ]


def construir_grafo(modelo: BaseChatModel, checkpointer: BaseCheckpointSaver | None):
    async def hidratar(state: Estado, runtime: Runtime[ContextoAnalitico]) -> dict[str, Any]:
        ctx = runtime.context
        ferramentas = await ctx.api.listar_ferramentas()
        return {
            **estado_do_turno(),
            "perfil": ctx.perfil.model_dump(),
            "catalogo": montar_catalogo(
                ferramentas,
                ctx.perfil,
                () if ctx.somente_leitura else ESCRITAS,
                # o gráfico do cartão (#134) só no chat web; no WhatsApp é o PNG
                LOCAIS if ctx.origem == "web" else (),
            ),
            "hoje": ctx.hoje().isoformat(),
        }

    async def planejar(state: Estado, runtime: Runtime[ContextoAnalitico]) -> dict[str, Any]:
        conversa = [
            m
            for m in (state.get("messages") or [])[-8:]
            if isinstance(m, HumanMessage) or (isinstance(m, AIMessage) and not m.tool_calls)
        ]
        try:
            r = await modelo.ainvoke([SystemMessage(planejador.SISTEMA), *conversa[-6:]])
        except Exception:  # noqa: BLE001 - sem plano a conversa segue igual
            return {}
        return {"plano": planejador.ler_plano(texto_de(r))}

    async def agente(state: Estado, runtime: Runtime[ContextoAnalitico]) -> dict[str, Any]:
        encerrar = bool(state.get("encerrar"))
        funcoes = [] if encerrar else [c["funcao"] for c in state.get("catalogo") or []]
        sistema = prompt_sistema(
            state.get("perfil") or {},
            date.fromisoformat(state["hoje"]),
            limite=runtime.context.limite,
            plano=state.get("plano"),
            reflexoes=state.get("reflexoes"),
            encerrar=encerrar,
            origem=runtime.context.origem,
        )
        historico = trim_messages(
            state.get("messages") or [],
            strategy="last",
            token_counter=len,
            max_tokens=MAX_MENSAGENS,
            start_on="human",
            include_system=False,
        )
        llm = modelo.bind_tools(funcoes) if funcoes else modelo
        resposta = await llm.ainvoke([SystemMessage(sistema), *historico])
        if not isinstance(resposta, AIMessage):
            resposta = AIMessage(content=texto_de(resposta))
        atualizacao: dict[str, Any] = {"messages": [resposta], "refazer": False}
        if chamadas(resposta):
            atualizacao["rodadas"] = (state.get("rodadas") or 0) + 1
        return atualizacao

    async def ferramentas(state: Estado, runtime: Runtime[ContextoAnalitico]) -> dict[str, Any]:
        ctx = runtime.context
        catalogo = state.get("catalogo") or []
        leituras = nomes_por_tipo(catalogo, "leitura")
        confirmaveis = nomes_por_tipo(catalogo, "confirmavel")
        locais = nomes_por_tipo(catalogo, "local")
        decisoes = state.get("decisoes") or {}
        prontas: list[tuple[dict[str, Any], ResultadoMcp]] = []
        leituras_feitas: list[dict[str, Any]] = []
        locais_feitas: list[dict[str, Any]] = []
        escritas_feitas: list[dict[str, Any]] = []
        for n, c in enumerate(pendentes(state)):
            nome = c["name"]
            if c["erro"] is not None:
                prontas.append((c, _erro(str(c["erro"]))))
            elif n >= MAX_POR_VOLTA:
                prontas.append((c, _erro("Consultas demais de uma vez; faça em partes.")))
            elif nome in confirmaveis:
                decisao = decisoes.get(c["id"])
                args, falhou = preparar(c, state.get("messages") or [])
                if falhou is not None:
                    prontas.append((c, falhou))
                elif decisao is True:
                    escritas_feitas.append({**c, "args": args})
                elif decisao is False:
                    prontas.append((c, ResultadoMcp(texto=RECUSADA)))
            elif nome in leituras:
                leituras_feitas.append(c)
            elif nome in locais:
                locais_feitas.append(c)
            else:
                prontas.append((c, _erro(f"A consulta {nome!r} não existe para esta pessoa.")))

        async def ler(c: dict[str, Any]) -> ResultadoMcp:
            try:
                return await ctx.api.chamar_ferramenta(c["name"], c["args"])
            except Exception as exc:  # noqa: BLE001 - vira resultado com erro para o modelo
                return _erro(f"Falha ao consultar ({type(exc).__name__}).", "INTERNAL")

        lidas = await asyncio.gather(*(ler(c) for c in leituras_feitas))
        prontas += list(zip(leituras_feitas, lidas, strict=True))
        # locais (#134) depois das leituras: a fonte pode ser um cartão desta mesma volta
        conversa = [
            *(state.get("messages") or []),
            *(_resposta(c, r) for c, r in prontas),
        ]
        for c in locais_feitas:
            try:
                r = graficos.executar(c["args"], conversa)
            except Exception as exc:  # noqa: BLE001 - vira resultado com erro para o modelo
                r = _erro(f"Não deu para montar ({type(exc).__name__}).", "INTERNAL")
            prontas.append((c, r))
        for c in escritas_feitas:  # escrita uma por vez, depois das leituras
            e = escrita(c["name"])
            try:
                r = (
                    await e.executar(ctx.api, c["args"], ctx.id_mensagem, origem=ctx.origem)
                    if e
                    else None
                )
            except Exception as exc:  # noqa: BLE001
                r = _erro(f"Não deu para gravar ({type(exc).__name__}).", "INTERNAL")
            prontas.append((c, r or _erro("Escrita desconhecida.")))

        if not prontas:
            return {}
        novas = [_resposta(c, r) for c, r in prontas]
        artefatos = [
            {"tool_call_id": m.tool_call_id, "ferramenta": m.name, "artefato": m.artifact}
            for m in novas
            if m.artifact
        ]
        erros = [
            {"ferramenta": c["name"], "categoria": r.categoria, "texto": r.texto}
            for c, r in prontas
            if r.erro
        ]
        return {
            "messages": novas,
            "artefatos": [*(state.get("artefatos") or []), *artefatos],
            "usadas": [*(state.get("usadas") or []), *(c["name"] for c, _ in prontas)],
            "erros": erros,
        }

    async def refletir(state: Estado) -> dict[str, Any]:
        erro = next(e for e in state.get("erros") or [] if e.get("categoria") in CORRIGIVEIS)
        tentativa = (state.get("tentativas") or 0) + 1
        nomes = titulos(state.get("catalogo") or [])
        dica = reflexao_do_erro(
            erro["ferramenta"], nomes.get(erro["ferramenta"], ""), erro["texto"], tentativa
        )
        reflexoes = [*(state.get("reflexoes") or []), dica][-MAX_REFLEXOES:]
        return {"reflexoes": reflexoes, "tentativas": tentativa, "erros": []}

    async def validar(state: Estado, runtime: Runtime[ContextoAnalitico]) -> dict[str, Any]:
        mensagens = state.get("messages") or []
        achada = ultima_ai(mensagens)
        texto = texto_de(achada[1]) if achada else ""
        revalidacoes = state.get("revalidacoes") or 0
        if not texto.strip() or achada is None:
            return {"refazer": False}
        fontes = [
            q for a in state.get("artefatos") or [] for q in quantias_do_artefato(a["artefato"])
        ]
        turno = do_turno(mensagens)
        textos = [texto_de(m) for m in turno if isinstance(m, ToolMessage | HumanMessage)]
        faltando = nao_conferem(texto, fontes, textos)
        catalogo = state.get("catalogo") or []
        problemas = problemas_de_forma(texto, [c["nome"] for c in catalogo], runtime.context.limite)
        # canal custom do stream (o chat web vira evento `validation`); fora do stream, nada
        runtime.stream_writer(
            {"validacao": {"ok": not faltando and not problemas, "problemas": faltando + problemas}}
        )
        # depois da volta de correção, a resposta segue mesmo sem bater (o evento avisa)
        if (not faltando and not problemas) or revalidacoes >= MAX_REVALIDACOES:
            return {"refazer": False}
        reflexoes = [*(state.get("reflexoes") or []), reflexao_da_validacao(faltando, problemas)]
        return {
            "refazer": True,
            "revalidacoes": revalidacoes + 1,
            "reflexoes": reflexoes[-MAX_REFLEXOES:],
            # a resposta reprovada sai do histórico: a próxima pergunta não a herda
            "messages": [RemoveMessage(id=achada[1].id)] if achada[1].id else [],
        }

    async def orcamento(state: Estado) -> dict[str, Any]:
        return {
            "messages": [
                ToolMessage(content=NAO_EXECUTADA, tool_call_id=c["id"], name=c["name"])
                for c in pendentes(state)
            ],
            "encerrar": True,
            "parcial": True,
        }

    async def portao(state: Estado) -> dict[str, Any]:
        itens = confirmaveis_pendentes(state)
        if not itens:
            return {}
        nomes = titulos(state.get("catalogo") or [])
        mensagens = state.get("messages") or []
        acoes = []
        for c in itens:
            e = escrita(c["name"])
            args, _ = preparar(c, mensagens)
            acoes.append(
                {
                    "tool_call_id": c["id"],
                    "ferramenta": c["name"],
                    "titulo": nomes.get(c["name"], c["name"]),
                    "argumentos": args,
                    "resumo": e.descrever(args) if e else nomes.get(c["name"], c["name"]),
                }
            )
        # nada acima tem efeito colateral: na retomada este nó roda de novo do começo
        resposta = interrupt({"tipo": "confirmacao", "acoes": acoes})
        aprovado = afirmativo(resposta)
        decisoes = {**(state.get("decisoes") or {}), **{c["id"]: aprovado for c in itens}}
        atualizacao: dict[str, Any] = {"decisoes": decisoes}
        if not aprovado:
            mudou = isinstance(resposta, dict) and resposta.get("mudou_de_assunto") is True
            atualizacao["messages"] = [
                ToolMessage(
                    content=MUDOU_DE_ASSUNTO if mudou else RECUSADA,
                    tool_call_id=c["id"],
                    name=c["name"],
                )
                for c in itens
            ]
            if mudou:
                # a pergunta nova vem no próximo turno: fecha este sem gastar o modelo
                atualizacao["messages"].append(AIMessage(content=NAO_GRAVEI))
        return atualizacao

    async def fechar(state: Estado) -> dict[str, Any]:
        mensagens = state.get("messages") or []
        ultima = mensagens[-1] if mensagens else None
        if isinstance(ultima, AIMessage) and not chamadas(ultima) and texto_de(ultima).strip():
            return {}
        faltam = pendentes(state)
        aviso = LIMITE_DE_PASSOS if faltam or state.get("parcial") else SEM_RESPOSTA
        return {
            "messages": [
                *(
                    ToolMessage(content=NAO_EXECUTADA, tool_call_id=c["id"], name=c["name"])
                    for c in faltam
                ),
                AIMessage(content=aviso),
            ]
        }

    def depois_de_hidratar(_: Estado, runtime: Runtime[ContextoAnalitico]) -> str:
        return "planejar" if runtime.context.planejar else "agente"

    def depois_do_agente(state: Estado) -> str:
        if not pendentes(state):
            return "validar"
        if state.get("encerrar"):
            return "fechar"
        if (state.get("rodadas") or 0) > MAX_VOLTAS:
            return "orcamento"
        if confirmaveis_pendentes(state):
            return "portao"
        return "ferramentas"

    def depois_das_ferramentas(state: Estado) -> str:
        corrigivel = any(e.get("categoria") in CORRIGIVEIS for e in state.get("erros") or [])
        if corrigivel and (state.get("tentativas") or 0) < MAX_TENTATIVAS:
            return "refletir"
        return "agente"

    def depois_do_portao(state: Estado) -> str:
        mensagens = state.get("messages") or []
        if mensagens and isinstance(mensagens[-1], AIMessage) and not chamadas(mensagens[-1]):
            return "fechar"
        return "ferramentas" if pendentes(state) else "agente"

    def depois_do_orcamento(_: Estado, runtime: Runtime[ContextoAnalitico]) -> str:
        return "agente" if runtime.context.resumo_parcial else "fechar"

    def depois_de_validar(state: Estado) -> str:
        return "agente" if state.get("refazer") else "fechar"

    g = StateGraph(Estado, context_schema=ContextoAnalitico)
    g.add_node("hidratar", hidratar)
    g.add_node("planejar", planejar)
    g.add_node("agente", agente)
    g.add_node("ferramentas", ferramentas)
    g.add_node("refletir", refletir)
    g.add_node("validar", validar)
    g.add_node("orcamento", orcamento)
    g.add_node("portao", portao)
    g.add_node("fechar", fechar)
    g.add_edge(START, "hidratar")
    g.add_conditional_edges("hidratar", depois_de_hidratar, ["planejar", "agente"])
    g.add_edge("planejar", "agente")
    g.add_conditional_edges(
        "agente", depois_do_agente, ["validar", "fechar", "orcamento", "portao", "ferramentas"]
    )
    g.add_conditional_edges("ferramentas", depois_das_ferramentas, ["refletir", "agente"])
    g.add_edge("refletir", "agente")
    g.add_conditional_edges("portao", depois_do_portao, ["ferramentas", "agente", "fechar"])
    g.add_conditional_edges("orcamento", depois_do_orcamento, ["agente", "fechar"])
    g.add_conditional_edges("validar", depois_de_validar, ["agente", "fechar"])
    g.add_edge("fechar", END)
    return g.compile(checkpointer=checkpointer)
