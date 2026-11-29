"""Apoio aos testes do grafo analítico: MCP falso, delegador falso e o responder montado."""

from __future__ import annotations

from collections.abc import Callable
from datetime import date
from typing import Any

import httpx
from langgraph.checkpoint.memory import MemorySaver

from agent.analitico import CanalWhatsApp, ResponderAnalitico, construir_grafo
from agent.analitico.api import Delegacao, FerramentaMcp, PerfilDelegado, ResultadoMcp
from agent.analitico.estado import ContextoAnalitico

HOJE = date(2026, 11, 28)
TOKEN = "token-delegado-secreto-123"
GESTORA = PerfilDelegado(
    id="u-ana", nome="Ana", papel="gestor_filial", filial_id="f-sinop", departamento_ids=[]
)
DIRETORIA = PerfilDelegado(id="u-diretoria", nome="Helena", papel="diretoria")

GASTOS = {
    "kind": "metric",
    "title": "Gasto com diesel",
    "period": {"from": "2026-10-01", "to": "2026-10-31"},
    "value": 1234567,
    "unit": "centavos",
    "change": {"value": 12.5, "unit": "percentual", "label": "vs setembro"},
}


def ferramenta(nome: str, *, leitura: bool = True) -> FerramentaMcp:
    return FerramentaMcp(
        nome=nome,
        titulo=nome.replace("_", " ").capitalize(),
        descricao=f"Consulta {nome}",
        esquema={"type": "object", "properties": {}},
        somente_leitura=leitura,
    )


CATALOGO = [
    ferramenta("gastos_por_periodo"),
    ferramenta("opcoes_filtro"),
    ferramenta("checklists_semana"),
    ferramenta("apagar_tudo", leitura=False),  # RESTRICTED: nunca vai ao modelo
]


class ApiFalsa:
    """MCP e REST falsos. `respostas[nome]` = lista de ResultadoMcp (um por chamada) ou
    função dos argumentos."""

    def __init__(
        self,
        respostas: dict[str, list[ResultadoMcp] | Callable[[dict], ResultadoMcp]] | None = None,
        *,
        catalogo: list[FerramentaMcp] | None = None,
        semana: list[dict[str, Any]] | None = None,
    ) -> None:
        self.respostas = respostas or {}
        self.catalogo = CATALOGO if catalogo is None else catalogo
        self.semana = semana or []
        self.chamadas: list[tuple[str, dict]] = []
        self.posts: list[tuple[str, dict]] = []
        self.puts: list[tuple[str, dict]] = []
        # GET/PUT de outras rotas (ex.: /agente/assinaturas, #104)
        self.rotas: dict[str, Any] = {}
        self.ao_put: Callable[[str, dict], Any] | None = None
        self.gets: list[str] = []
        self.fechada = 0

    async def listar_ferramentas(self) -> list[FerramentaMcp]:
        return list(self.catalogo)

    async def chamar_ferramenta(self, nome: str, argumentos: dict[str, Any]) -> ResultadoMcp:
        self.chamadas.append((nome, argumentos))
        resposta = self.respostas.get(nome)
        if callable(resposta):
            return resposta(argumentos)
        if resposta:
            return resposta.pop(0)
        return ResultadoMcp(texto=f"{nome}: nada")

    async def get(self, caminho: str, params: dict | None = None) -> Any:
        self.gets.append(caminho)
        if caminho in self.rotas:
            resposta = self.rotas[caminho]
            if isinstance(resposta, Exception):
                raise resposta
            return resposta
        return self.semana

    async def post(self, caminho: str, corpo: dict[str, Any]) -> Any:
        self.posts.append((caminho, corpo))
        if "conflito" in caminho:
            req = httpx.Request("POST", caminho)
            raise httpx.HTTPStatusError(
                "409", request=req, response=httpx.Response(409, request=req)
            )
        return {"ok": True}

    async def put(self, caminho: str, corpo: dict[str, Any]) -> Any:
        self.puts.append((caminho, corpo))
        if self.ao_put is not None:
            return self.ao_put(caminho, corpo)
        return {"ok": True}

    async def aclose(self) -> None:
        self.fechada += 1


# Artefato `file` como o /mcp devolve em gerar_relatorio (#102). Dados simulados.
RELATORIO_XLSX = {
    "kind": "file",
    "title": "Relatório de gastos (XLSX)",
    "subtitle": "Sua área: AM Sinop",
    "period": {"from": "2026-10", "to": "2026-10"},
    "url": "https://bucket.s3.test/relatorios/u-ana/1.xlsx?X-Amz-Signature=abc",
    "name": "relatorio-gastos-2026-10.xlsx",
    "mimetype": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "size": 6120,
}
GRAFICO_PNG = {
    "kind": "file",
    "title": "Bloqueios de outubro",
    "url": "https://bucket.s3.test/relatorios/u-ana/2.png?X-Amz-Signature=def",
    "name": "grafico-bloqueios-2026-10.png",
    "mimetype": "image/png",
}


class EvolutionFalsa:
    """`sendMedia` falso: guarda o que foi enviado; `falhar=True` simula a Evolution fora."""

    def __init__(self, falhar: bool = False) -> None:
        self.falhar = falhar
        self.midias: list[dict[str, Any]] = []

    async def enviar_midia(self, numero: str, **kw: Any) -> dict[str, Any]:
        if self.falhar:
            raise RuntimeError("evolution fora")
        self.midias.append({"numero": numero, **kw})
        return {"key": {"id": f"m{len(self.midias)}"}}


class DelegadorFalso:
    def __init__(self, perfil: PerfilDelegado = GESTORA, falhar: bool = False) -> None:
        self.perfil = perfil
        self.falhar = falhar
        self.pedidos: list[str] = []

    async def emitir(self, usuario_id: str) -> Delegacao:
        self.pedidos.append(usuario_id)
        if self.falhar:
            raise RuntimeError("api fora")
        return Delegacao(token=TOKEN, perfil=self.perfil, expira=1e12)


def contexto(api: ApiFalsa, perfil: PerfilDelegado = GESTORA, **kw: Any) -> ContextoAnalitico:
    return ContextoAnalitico(api=api, perfil=perfil, id_mensagem="m1", hoje=lambda: HOJE, **kw)


def responder(
    modelo,
    api: ApiFalsa,
    perfil: PerfilDelegado = GESTORA,
    checkpointer=None,
    canal: CanalWhatsApp | None = None,
    **kw: Any,
) -> tuple[ResponderAnalitico, list[str]]:
    tokens: list[str] = []

    def fabrica(token: str) -> ApiFalsa:
        tokens.append(token)
        return api

    r = ResponderAnalitico(
        construir_grafo(modelo, checkpointer or MemorySaver()),
        DelegadorFalso(perfil),
        fabrica,
        canal or CanalWhatsApp(),
        hoje=lambda: HOJE,
        **kw,
    )
    return r, tokens
