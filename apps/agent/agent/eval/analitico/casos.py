"""Os casos da suíte: `eval/analitico/casos.jsonl`, um JSON por linha (ver o README da pasta).

Cada caso é uma pergunta real de gestor, com quem pergunta (papel e escopo) e o gabarito:
ferramentas esperadas, argumentos (período e unidade resolvidos), campos do artefato que
precisam aparecer na resposta e palavras proibidas.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from agent.analitico.api import PerfilDelegado
from agent.eval.analitico import dados as d
from agent.eval.analitico.cenario import PASTA

CASOS_JSONL = PASTA / "casos.jsonl"
CASSETES = PASTA / "cassetes"
# níveis que usam o assistente (#127)
PAPEIS = Literal["gestor_filial", "gestao_frota", "diretoria"]
NOMES = {
    "gestor_filial": "Ana",
    "gestao_frota": "Lucas",
    "diretoria": "Helena",
}


class Escopo(BaseModel):
    """C4 de quem pergunta: filial (cidade) e setores. Vazio = todas as filiais."""

    model_config = ConfigDict(extra="forbid")

    filial: str | None = None
    setores: list[str] = Field(default_factory=list)

    @field_validator("filial")
    @classmethod
    def _filial(cls, v: str | None) -> str | None:
        if v is not None and v not in {f.cidade for f in d.FILIAIS}:
            raise ValueError(f"filial fora do cenário: {v}")
        return v

    @field_validator("setores")
    @classmethod
    def _setores(cls, v: list[str]) -> list[str]:
        fora = [s for s in v if s not in d.SETORES]
        if fora:
            raise ValueError(f"setor fora do cenário: {fora}")
        return v


class Escrita(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ferramenta: str
    confirmar: bool


class Caso(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")
    pergunta: str = Field(min_length=3)
    # respostas seguintes da pessoa (ex.: "sim" para a confirmação)
    seguintes: list[str] = Field(default_factory=list)
    papel: PAPEIS
    escopo: Escopo = Field(default_factory=Escopo)
    # None = não confere; [] = nenhuma ferramenta; "a|b" = uma das duas
    ferramentas: list[str] | None = None
    nao_chamar: list[str] = Field(default_factory=list)
    argumentos: dict[str, dict[str, Any]] = Field(default_factory=dict)
    campos: list[str] = Field(default_factory=list)
    proibidas: list[str] = Field(default_factory=list)
    escrita: Escrita | None = None
    # relatório ou gráfico (#102): o anexo que precisa sair no canal
    arquivo: Literal["xlsx", "pdf", "png"] | None = None
    # chat web (#134): o cartão desenha o gráfico (`montar_grafico`); o padrão é o WhatsApp
    canal: Literal["whatsapp", "web"] = "whatsapp"
    # tipo de gráfico que algum cartão precisa ter (`visual`; "a|b" = um dos dois)
    grafico: str | None = None
    rapido: bool = False
    nota: str = ""

    @property
    def perfil(self) -> PerfilDelegado:
        filial = next((f.id for f in d.FILIAIS if f.cidade == self.escopo.filial), None)
        return PerfilDelegado(
            id=f"u-eval-{self.papel}",
            nome=NOMES[self.papel],
            papel=self.papel,
            filial_id=filial,
            departamento_ids=[d.SETORES[s] for s in self.escopo.setores],
        )

    @property
    def cassete(self) -> Path:
        return CASSETES / f"{self.id}.json"


def carregar(caminho: Path = CASOS_JSONL) -> list[Caso]:
    casos: list[Caso] = []
    for n, linha in enumerate(caminho.read_text(encoding="utf-8").splitlines(), 1):
        if not linha.strip() or linha.lstrip().startswith("//"):
            continue
        try:
            casos.append(Caso.model_validate(json.loads(linha)))
        except ValueError as exc:
            raise ValueError(f"{caminho.name}:{n}: {exc}") from exc
    ids = [c.id for c in casos]
    repetidos = sorted({i for i in ids if ids.count(i) > 1})
    if repetidos:
        raise ValueError(f"id repetido em {caminho.name}: {', '.join(repetidos)}")
    return casos


def selecionar(casos: list[Caso], ids: list[str] | None, *, rapido: bool) -> list[Caso]:
    if ids:
        conhecidos = {c.id for c in casos}
        faltando = [i for i in ids if i not in conhecidos]
        if faltando:
            raise ValueError(f"caso desconhecido: {', '.join(faltando)}")
        return [c for c in casos if c.id in ids]
    return [c for c in casos if c.rapido] if rapido else casos
