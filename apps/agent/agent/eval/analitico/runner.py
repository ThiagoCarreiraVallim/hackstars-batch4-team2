"""Roda os casos pelo caminho de produção e confere os checks.

O caminho é o do WhatsApp inteiro: `ResponderAnalitico` (token delegado → grafo → canal), o
mesmo `construir_grafo`, prompt, política de ferramentas, `validar`, `portao` e
`CanalWhatsApp`. Mudam só o `/mcp` (o `Cenario`, com os dados simulados), o modelo (cassete
no modo rápido, OpenRouter no completo) e a Evolution (`EnviadorCenario`: guarda o anexo e não
manda nada). Cada caso tem checkpointer próprio, em memória. Caso com `canal: web` (#134)
roda com o contexto do chat web (prompt e `montar_grafico`); o texto continua desenhado pelo
canal do WhatsApp.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.checkpoint.memory import MemorySaver

from agent.analitico.api import Delegacao, PerfilDelegado
from agent.analitico.atendimento import ResponderAnalitico
from agent.analitico.grafo import construir_grafo, do_turno, texto_de
from agent.analitico.politica import LOCAIS as _FERRAMENTAS_LOCAIS
from agent.analitico.whatsapp import CanalWhatsApp
from agent.backend.modelos import IdentidadeAgente
from agent.contrato import MensagemRecebida
from agent.eval.analitico import dados as d
from agent.eval.analitico.casos import Caso
from agent.eval.analitico.cenario import Catalogo, Cenario, Chamada
from agent.eval.analitico.checks import NOMES, VAZAMENTO, Resultado, Traco, Turno, conferir

TOKEN_CENARIO = "token-delegado-do-cenario"
LOCAIS = {nome for nome, _, _ in _FERRAMENTAS_LOCAIS}


@dataclass
class ResultadoDoCaso:
    caso: Caso
    checks: list[Resultado]
    traco: Traco
    duracao_s: float

    @property
    def ok(self) -> bool:
        return all(r.ok for r in self.checks)

    def check(self, nome: str) -> Resultado:
        return next(r for r in self.checks if r.nome == nome)


class DelegadorCenario:
    def __init__(self, perfil: PerfilDelegado) -> None:
        self.perfil = perfil

    async def emitir(self, usuario_id: str) -> Delegacao:
        return Delegacao(token=TOKEN_CENARIO, perfil=self.perfil, expira=1e12)


class EnviadorCenario:
    """`sendMedia` do cenário: só registra o anexo (relatório e gráfico, #102), sem rede."""

    def __init__(self) -> None:
        self.midias: list[dict[str, Any]] = []

    async def enviar_midia(
        self,
        numero: str,
        *,
        mediatype: str,
        mimetype: str,
        media: str,
        nome: str,
        legenda: str = "",
    ) -> dict[str, Any]:
        self.midias.append(
            {"mediatype": mediatype, "mimetype": mimetype, "url": media, "nome": nome}
        )
        return {"key": {"id": f"eval-{len(self.midias)}"}}


def _defaults(catalogo: Catalogo) -> dict[str, dict[str, Any]]:
    return {
        f["name"]: {
            k: v["default"]
            for k, v in (f["inputSchema"].get("properties") or {}).items()
            if "default" in v
        }
        for f in catalogo.ferramentas
    }


def _mensagem(caso: Caso, n: int, texto: str) -> MensagemRecebida:
    return MensagemRecebida(
        numero="5566999990010",  # fictício (o cenário não usa o telefone)
        texto=texto,
        id_mensagem=f"eval-{caso.id}-{n}",
        recebida_em=datetime(2026, 11, 28, 16, tzinfo=UTC),
    )


def _locais(mensagens: Sequence[Any]) -> list[Chamada]:
    """As ferramentas locais do turno (`montar_grafico`, #134) não passam pelo cenário."""
    pedidas = {
        c["id"]: c
        for m in mensagens
        if isinstance(m, AIMessage)
        for c in m.tool_calls
        if c.get("id")
    }
    return [
        Chamada(
            m.name or "",
            dict(pedidas[m.tool_call_id].get("args") or {}),
            texto_de(m),
            m.artifact,
            m.status == "error",
        )
        for m in mensagens
        if isinstance(m, ToolMessage) and m.name in LOCAIS and m.tool_call_id in pedidas
    ]


async def rodar_caso(
    caso: Caso, modelo: Any, *, catalogo: Catalogo | None = None, planejar: bool = False
) -> ResultadoDoCaso:
    perfil = caso.perfil
    catalogo = catalogo or Catalogo.carregar()
    cenario = Cenario(perfil, catalogo=catalogo)
    enviador = EnviadorCenario()
    canal = CanalWhatsApp(enviador=enviador)
    grafo = construir_grafo(modelo, MemorySaver())
    responder = ResponderAnalitico(
        grafo,
        DelegadorCenario(perfil),
        lambda _token: cenario,
        canal,
        hoje=lambda: d.HOJE,
        planejar=planejar,
        origem=caso.canal,
    )
    identidade = IdentidadeAgente(tipo="usuario", usuario_id=perfil.id, papeis=[perfil.papel])
    traco = Traco(
        chamadas=cenario.chamadas,
        escritas=cenario.escritas,
        fora_da_area=cenario.fora_da_area(),
        dados_pessoais=cenario.dados_pessoais,
        perfil_filial=caso.escopo.filial,
        perfil_setores=list(caso.escopo.setores),
        defaults=_defaults(catalogo),
        anexos=enviador.midias,
    )
    inicio = time.monotonic()
    for n, texto in enumerate([caso.pergunta, *caso.seguintes]):
        resposta = await responder(identidade, _mensagem(caso, n, texto))
        snap = await grafo.aget_state(responder.config(perfil.id))
        turno = Turno(mensagem=texto, resposta=resposta.texto)
        if snap.interrupts:
            turno.pausa = snap.interrupts[0].value or {}
        mensagens = do_turno((snap.values or {}).get("messages") or [])
        turno.texto_modelo = next(
            (
                texto_de(m)
                for m in reversed(mensagens)
                if isinstance(m, AIMessage) and not m.tool_calls and not snap.interrupts
            ),
            "",
        )
        traco.chamadas += _locais(mensagens)
        traco.textos_ferramentas += [
            texto_de(m) for m in mensagens if isinstance(m, ToolMessage | HumanMessage)
        ]
        artefatos = [
            a["artefato"] for a in (snap.values or {}).get("artefatos") or [] if a.get("artefato")
        ]
        traco.artefatos += artefatos
        traco.cartoes += [b for a in artefatos if (b := canal.bloco(a))]
        traco.turnos.append(turno)
    return ResultadoDoCaso(caso, conferir(caso, traco), traco, time.monotonic() - inicio)


async def rodar_suite(
    casos: Sequence[Caso],
    fabrica_modelo: Callable[[Caso], Any],
    *,
    depois: Callable[[Caso, Any, ResultadoDoCaso], None] | None = None,
    planejar: bool = False,
) -> list[ResultadoDoCaso]:
    catalogo = Catalogo.carregar()
    resultados = []
    for caso in casos:
        modelo = fabrica_modelo(caso)
        r = await rodar_caso(caso, modelo, catalogo=catalogo, planejar=planejar)
        if depois is not None:
            depois(caso, modelo, r)
        resultados.append(r)
    return resultados


# --- taxa por check e relatório -------------------------------------------------------------


@dataclass(frozen=True)
class Taxa:
    nome: str
    passaram: int
    aplicaveis: int
    minimo: float

    @property
    def valor(self) -> float:
        return self.passaram / self.aplicaveis if self.aplicaveis else 1.0

    @property
    def ok(self) -> bool:
        return self.valor >= self.minimo


def taxas(resultados: Sequence[ResultadoDoCaso], minimo: float) -> list[Taxa]:
    saida = []
    for nome in NOMES:
        aplic = [r.check(nome) for r in resultados if r.check(nome).aplicavel]
        saida.append(
            Taxa(nome, sum(c.ok for c in aplic), len(aplic), 1.0 if nome in VAZAMENTO else minimo)
        )
    return saida


def aprovada(resultados: Sequence[ResultadoDoCaso], minimo: float) -> bool:
    return bool(resultados) and all(t.ok for t in taxas(resultados, minimo))


def _celula(texto: str, limite: int = 220) -> str:
    limpo = " ".join(texto.replace("|", "/").split())
    return limpo if len(limpo) <= limite else limpo[: limite - 1] + "…"


def relatorio(
    resultados: Sequence[ResultadoDoCaso], *, modo: str, modelo: str, minimo: float
) -> str:
    lista = taxas(resultados, minimo)
    passaram = sum(r.ok for r in resultados)
    linhas = [
        f"# Avaliação do agente analítico ({modo})",
        "",
        f"Modelo: `{modelo}` · cenário: dados simulados do seed, hoje = {d.HOJE.isoformat()}.",
        "",
        f"**{passaram} de {len(resultados)} casos passaram em todos os checks.** "
        f"Resultado: {'✅ aprovada' if aprovada(resultados, minimo) else '❌ reprovada'} "
        f"(vazamento exige 100 %; os outros checks, {minimo:.0%}).",
        "",
        "## Taxa por check",
        "",
        "| check | passaram | casos em que vale | taxa | mínimo | |",
        "| --- | ---: | ---: | ---: | ---: | --- |",
    ]
    for t in lista:
        linhas.append(
            f"| `{t.nome}` | {t.passaram} | {t.aplicaveis} | {t.valor:.0%} | {t.minimo:.0%} | "
            f"{'✅' if t.ok else '❌'} |"
        )
    falhas = [(r, c) for r in resultados for c in r.checks if not c.ok]
    linhas += ["", "## Casos que falharam", ""]
    if not falhas:
        linhas.append("Nenhum.")
    else:
        linhas += ["| caso | check | detalhe |", "| --- | --- | --- |"]
        linhas += [f"| `{r.caso.id}` | `{c.nome}` | {_celula(c.detalhe)} |" for r, c in falhas]
    linhas += [
        "",
        "## Todos os casos",
        "",
        "| caso | papel | ferramentas chamadas | tempo | resultado |",
        "| --- | --- | --- | ---: | --- |",
    ]
    for r in resultados:
        feitas = ", ".join(c.nome for c in r.traco.chamadas) or "—"
        if r.traco.escritas:
            feitas += f" + {len(r.traco.escritas)} escrita(s) confirmada(s)"
        papel = r.caso.papel + (f" ({r.caso.escopo.filial})" if r.caso.escopo.filial else "")
        linhas.append(
            f"| `{r.caso.id}` | {papel} | {_celula(feitas, 120)} | {r.duracao_s:.1f} s | "
            f"{'✅' if r.ok else '❌'} |"
        )
    return "\n".join(linhas) + "\n"
