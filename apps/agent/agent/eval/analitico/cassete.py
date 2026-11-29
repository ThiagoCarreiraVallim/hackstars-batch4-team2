"""Cassete: as respostas do modelo de um caso, em ordem, num JSON.

- `ModeloCassete` toca a cassete no modo rápido: sem rede, sempre a mesma conversa. O grafo
  roda inteiro (ferramentas no cenário, validar, portão, canal); só o modelo é gravado.
- `Gravador` embrulha o modelo de verdade no `--completo --gravar` e guarda cada resposta.

Formato (`eval/analitico/cassetes/<id>.json`):

    {"caso": "...", "origem": "openrouter/<modelo>" | "escrita à mão",
     "respostas": [{"content": "", "tool_calls": [{"name": "...", "args": {}, "id": "c1"}]},
                   {"content": "texto final"}]}
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from langchain_core.messages import AIMessage

from agent.analitico.grafo import texto_de


class CasseteEsgotada(RuntimeError):
    """O grafo pediu mais respostas do que a cassete tem (o fluxo mudou: grave de novo)."""


def para_json(m: Any) -> dict[str, Any]:
    saida: dict[str, Any] = {"content": texto_de(m) if hasattr(m, "content") else str(m)}
    chamadas = [
        {"name": c["name"], "args": c.get("args") or {}, "id": c["id"]}
        for c in getattr(m, "tool_calls", None) or []
    ]
    if chamadas:
        saida["tool_calls"] = chamadas
    return saida


def de_json(r: dict[str, Any]) -> AIMessage:
    return AIMessage(content=r.get("content") or "", tool_calls=r.get("tool_calls") or [])


def ler(caminho: Path) -> dict[str, Any]:
    return json.loads(caminho.read_text(encoding="utf-8"))


def escrever(caminho: Path, caso: str, origem: str, respostas: list[dict[str, Any]]) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    corpo = {"caso": caso, "origem": origem, "respostas": respostas}
    caminho.write_text(json.dumps(corpo, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


class ModeloCassete:
    """Duck typing do `BaseChatModel` no que o grafo usa: `bind_tools` e `ainvoke`."""

    def __init__(self, respostas: list[dict[str, Any]]) -> None:
        self.respostas = list(respostas)
        self.usadas = 0

    @classmethod
    def de_arquivo(cls, caminho: Path) -> ModeloCassete:
        return cls(ler(caminho)["respostas"])

    def bind_tools(self, tools: Any, **_: Any) -> ModeloCassete:
        return self

    async def ainvoke(self, mensagens: Any, *_: Any, **__: Any) -> AIMessage:
        if self.usadas >= len(self.respostas):
            raise CasseteEsgotada(f"cassete sem a resposta {self.usadas + 1}")
        r = self.respostas[self.usadas]
        self.usadas += 1
        return de_json(r)


class _Vinculado:
    def __init__(self, gravador: Gravador, interno: Any) -> None:
        self._gravador = gravador
        self._interno = interno

    async def ainvoke(self, mensagens: Any, *args: Any, **kwargs: Any) -> Any:
        r = await self._interno.ainvoke(mensagens, *args, **kwargs)
        self._gravador.respostas.append(para_json(r))
        return r


class Gravador:
    """Embrulha o modelo de verdade e guarda cada resposta, na ordem em que o grafo pediu."""

    def __init__(self, modelo: Any) -> None:
        self.modelo = modelo
        self.respostas: list[dict[str, Any]] = []

    def bind_tools(self, tools: Any, **kwargs: Any) -> _Vinculado:
        return _Vinculado(self, self.modelo.bind_tools(tools, **kwargs))

    async def ainvoke(self, mensagens: Any, *args: Any, **kwargs: Any) -> Any:
        return await _Vinculado(self, self.modelo).ainvoke(mensagens, *args, **kwargs)
