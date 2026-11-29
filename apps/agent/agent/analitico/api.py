"""Fronteira com a apps/api para o grafo analítico (#99): token delegado, `/mcp` e REST.

- `DelegadorHttp` pede `POST /auth/token-delegado` com o token de serviço do agente e guarda
  o token (15 min) na memória do processo, nunca no estado do grafo.
- `ApiDelegadaHttp` fala com o `/mcp` (JSON-RPC `tools/list` e `tools/call`) e com as rotas
  REST, sempre com o token delegado de quem pergunta. A API aplica papel, escopo e C4.

Trocar a origem dos dados (outro servidor MCP, um falso nos testes) é trocar a `ApiDelegada`.
"""

from __future__ import annotations

import re
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx
from pydantic import BaseModel, Field, ValidationError

ERRO_CATEGORIA = re.compile(r"^\[([A-Z_]+)\]")
MARGEM_TOKEN_S = 60.0


class PerfilDelegado(BaseModel):
    """Quem pergunta, como o token delegado descreve (papel, filial e setores do C4)."""

    id: str
    nome: str | None = None
    papel: str | None = None
    filial_id: str | None = None
    departamento_ids: list[str] = Field(default_factory=list)


class RespostaToken(BaseModel):
    token: str = Field(min_length=10)
    expira_em_segundos: int = Field(default=900, gt=0)
    usuario: PerfilDelegado


@dataclass(frozen=True)
class Delegacao:
    token: str = field(repr=False)
    perfil: PerfilDelegado
    expira: float  # relógio monotônico


@dataclass(frozen=True)
class FerramentaMcp:
    nome: str
    titulo: str
    descricao: str
    esquema: dict[str, Any]
    somente_leitura: bool
    artefato: str | None = None

    def para_modelo(self) -> dict[str, Any]:
        """Formato de função da OpenAI (o OpenRouter aceita)."""
        return {
            "type": "function",
            "function": {
                "name": self.nome,
                "description": self.descricao,
                "parameters": self.esquema or {"type": "object", "properties": {}},
            },
        }


@dataclass(frozen=True)
class ResultadoMcp:
    texto: str
    artefato: dict[str, Any] | None = None
    erro: bool = False
    # INVALID_INPUT, NOT_FOUND, CONFLICT, UNAUTHORIZED, RATE_LIMITED, INTERNAL ou None
    categoria: str | None = None


class ErroApi(Exception):
    """A API não respondeu como devia (rede, 5xx, 401/403, resposta fora do contrato)."""


class Delegador(Protocol):
    async def emitir(self, usuario_id: str) -> Delegacao: ...


class ApiDelegada(Protocol):
    """O que o grafo usa da API, com a identidade de quem pergunta."""

    async def listar_ferramentas(self) -> list[FerramentaMcp]: ...
    async def chamar_ferramenta(self, nome: str, argumentos: dict[str, Any]) -> ResultadoMcp: ...
    async def get(self, caminho: str, params: dict[str, Any] | None = None) -> Any: ...
    async def post(self, caminho: str, corpo: dict[str, Any]) -> Any: ...
    async def put(self, caminho: str, corpo: dict[str, Any]) -> Any: ...


class DelegadorHttp:
    def __init__(
        self,
        base_url: str,
        token_servico: str,
        *,
        client: httpx.AsyncClient | None = None,
        relogio: Callable[[], float] = time.monotonic,
    ) -> None:
        self._client = client or httpx.AsyncClient(
            base_url=base_url.rstrip("/"),
            headers={"Authorization": f"Bearer {token_servico}"},
            timeout=15,
        )
        self._relogio = relogio
        self._cache: dict[str, Delegacao] = {}

    async def emitir(self, usuario_id: str) -> Delegacao:
        guardada = self._cache.get(usuario_id)
        if guardada is not None and guardada.expira - MARGEM_TOKEN_S > self._relogio():
            return guardada
        try:
            r = await self._client.post("/auth/token-delegado", json={"usuario_id": usuario_id})
            r.raise_for_status()
            dados = RespostaToken.model_validate(r.json())
        except (httpx.HTTPError, ValidationError, ValueError) as exc:
            raise ErroApi(f"token delegado: {type(exc).__name__}") from exc
        nova = Delegacao(
            token=dados.token,
            perfil=dados.usuario,
            expira=self._relogio() + dados.expira_em_segundos,
        )
        self._cache[usuario_id] = nova
        return nova

    async def aclose(self) -> None:
        await self._client.aclose()


def _categoria(texto: str) -> str | None:
    achado = ERRO_CATEGORIA.match(texto.strip())
    return achado.group(1) if achado else None


def _texto_do_conteudo(conteudo: Any) -> str:
    if not isinstance(conteudo, list):
        return ""
    return "\n".join(
        str(b.get("text", "")) for b in conteudo if isinstance(b, dict) and b.get("type") == "text"
    ).strip()


def ferramenta_de(bruta: dict[str, Any]) -> FerramentaMcp | None:
    """Item do `tools/list`; None se faltar o nome. Leitura só com `readOnlyHint` True."""
    nome = bruta.get("name")
    if not isinstance(nome, str) or not nome:
        return None
    anotacoes = bruta.get("annotations") if isinstance(bruta.get("annotations"), dict) else {}
    meta = bruta.get("_meta") if isinstance(bruta.get("_meta"), dict) else {}
    esquema = bruta.get("inputSchema") if isinstance(bruta.get("inputSchema"), dict) else {}
    return FerramentaMcp(
        nome=nome,
        titulo=str(bruta.get("title") or anotacoes.get("title") or nome),
        descricao=str(bruta.get("description") or ""),
        esquema=esquema,
        somente_leitura=anotacoes.get("readOnlyHint") is True,
        artefato=meta.get("frota/artefato")
        if isinstance(meta.get("frota/artefato"), str)
        else None,
    )


class ApiDelegadaHttp:
    def __init__(
        self, base_url: str, token: str, *, client: httpx.AsyncClient | None = None
    ) -> None:
        self._client = client or httpx.AsyncClient(base_url=base_url.rstrip("/"), timeout=30)
        self._headers = {"Authorization": f"Bearer {token}"}
        self._id = 0

    async def __aenter__(self) -> ApiDelegadaHttp:
        return self

    async def __aexit__(self, *_: object) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _rpc(self, metodo: str, params: dict[str, Any]) -> dict[str, Any]:
        self._id += 1
        corpo = {"jsonrpc": "2.0", "id": self._id, "method": metodo, "params": params}
        try:
            r = await self._client.post(
                "/mcp",
                json=corpo,
                headers={**self._headers, "Accept": "application/json, text/event-stream"},
            )
            r.raise_for_status()
            dados = r.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise ErroApi(f"mcp {metodo}: {type(exc).__name__}") from exc
        if not isinstance(dados, dict):
            raise ErroApi(f"mcp {metodo}: resposta fora do contrato")
        return dados

    async def listar_ferramentas(self) -> list[FerramentaMcp]:
        dados = await self._rpc("tools/list", {})
        brutas = (dados.get("result") or {}).get("tools")
        if not isinstance(brutas, list):
            raise ErroApi("tools/list sem a lista")
        return [f for b in brutas if isinstance(b, dict) and (f := ferramenta_de(b))]

    async def chamar_ferramenta(self, nome: str, argumentos: dict[str, Any]) -> ResultadoMcp:
        try:
            dados = await self._rpc("tools/call", {"name": nome, "arguments": argumentos})
        except ErroApi as exc:
            causa = exc.__cause__
            status = (
                causa.response.status_code if isinstance(causa, httpx.HTTPStatusError) else None
            )
            categoria = {401: "UNAUTHORIZED", 403: "UNAUTHORIZED", 429: "RATE_LIMITED"}.get(
                status or 0, "INTERNAL"
            )
            return ResultadoMcp(
                texto=f"[{categoria}] Falha ao consultar o sistema. Não repita; avise a pessoa.",
                erro=True,
                categoria=categoria,
            )
        if "error" in dados:
            erro = dados["error"] if isinstance(dados["error"], dict) else {}
            # -32602 = ferramenta fora do catálogo ou parâmetros inválidos
            return ResultadoMcp(
                texto=f"[INVALID_INPUT] {erro.get('message') or 'Chamada inválida.'}",
                erro=True,
                categoria="INVALID_INPUT",
            )
        resultado = dados.get("result") if isinstance(dados.get("result"), dict) else {}
        texto = _texto_do_conteudo(resultado.get("content")) or "(sem texto)"
        if resultado.get("isError") is True:
            return ResultadoMcp(texto=texto, erro=True, categoria=_categoria(texto) or "INTERNAL")
        estruturado = resultado.get("structuredContent")
        return ResultadoMcp(
            texto=texto, artefato=estruturado if isinstance(estruturado, dict) else None
        )

    async def get(self, caminho: str, params: dict[str, Any] | None = None) -> Any:
        limpos = {k: v for k, v in (params or {}).items() if v is not None}
        r = await self._client.get(caminho, params=limpos, headers=self._headers)
        r.raise_for_status()
        return r.json()

    async def post(self, caminho: str, corpo: dict[str, Any]) -> Any:
        r = await self._client.post(caminho, json=corpo, headers=self._headers)
        r.raise_for_status()
        return r.json() if r.content else None

    async def put(self, caminho: str, corpo: dict[str, Any]) -> Any:
        r = await self._client.put(caminho, json=corpo, headers=self._headers)
        r.raise_for_status()
        return r.json() if r.content else None
