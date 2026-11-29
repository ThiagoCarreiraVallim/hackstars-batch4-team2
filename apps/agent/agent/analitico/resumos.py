"""Resumos agendados (#104): a pergunta fixa de cada tipo, o cabeçalho e o rodapé da mensagem.

O grafo analítico responde a pergunta com as ferramentas do `/mcp` e o token delegado da
pessoa (mesmo escopo C4 de uma pergunta dela). As datas vêm prontas da API (relógio de
Cuiabá); o modelo não calcula período.

PDF do fechamento mensal (#102): quando o catálogo tiver `gerar_relatorio`, a pergunta do
`mensal_diretoria` pede o PDF e o `resumir` manda o arquivo (artefato `file`) como documento
no WhatsApp, antes do texto.
"""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel

from agent.analitico.prompt import MESES

TipoResumo = Literal["semanal_filial", "mensal_diretoria", "diario_bloqueios"]

TITULOS: dict[str, str] = {
    "semanal_filial": "Resumo semanal da filial",
    "mensal_diretoria": "Fechamento mensal da diretoria",
    "diario_bloqueios": "Bloqueios do dia",
}
# integração com a #102: ferramenta que gera o PDF do relatório (artefato `file`)
FERRAMENTA_PDF = "gerar_relatorio"
RODAPE = "Para parar de receber, envie *parar resumos*."
# resumo tem mais partes que uma resposta comum: cabe mais texto (o envio divide em balões)
LIMITE_RESUMO = 1500


class Intervalo(BaseModel):
    de: date
    ate: date


def _br(d: date) -> str:
    return d.strftime("%d/%m/%Y")


def _curta(d: date) -> str:
    return d.strftime("%d/%m")


def _mes(d: date) -> str:
    return f"{MESES[d.month - 1]} de {d.year}"


def pergunta(
    tipo: TipoResumo,
    periodo: Intervalo,
    anterior: Intervalo | None,
    *,
    com_pdf: bool = False,
) -> str:
    """Pergunta fixa do tipo, com as datas do período (e do anterior, para comparar)."""
    de, ate = _br(periodo.de), _br(periodo.ate)
    if tipo == "semanal_filial":
        antes = f" ({_br(anterior.de)} a {_br(anterior.ate)})" if anterior else ""
        return (
            f"Monte o resumo semanal da minha área de {de} a {ate}, em tópicos curtos:\n"
            f"1. gasto total da semana contra o da semana anterior{antes};\n"
            "2. bloqueios de cartão no período;\n"
            "3. percentual de checklists em dia;\n"
            "4. chamados atrasados;\n"
            "5. três destaques do que mais chamou atenção, um por linha."
        )
    if tipo == "mensal_diretoria":
        texto = (
            f"Monte o fechamento de {_mes(periodo.de)} ({de} a {ate}) para a diretoria, em "
            "tópicos curtos:\n"
            "1. gasto do mês por empresa;\n"
            "2. economia possível de combustível;\n"
            "3. nota da frota;\n"
            "4. ranking das filiais."
        )
        if com_pdf:
            texto += f"\nGere também o relatório em PDF do mês ({FERRAMENTA_PDF}, formato pdf)."
        return texto
    return (
        f"Quais bloqueios de cartão aconteceram em {de} na minha área e quais veículos seguem "
        "bloqueados hoje? Responda em tópicos curtos, com o total primeiro."
    )


def cabecalho(tipo: TipoResumo, periodo: Intervalo) -> str:
    titulo = TITULOS[tipo]
    if tipo == "mensal_diretoria":
        return f"*{titulo}* · {_mes(periodo.de)}"
    if periodo.de == periodo.ate:
        return f"*{titulo}* · {_curta(periodo.de)}"
    return f"*{titulo}* · {_curta(periodo.de)} a {_curta(periodo.ate)}"


def mensagem(tipo: TipoResumo, periodo: Intervalo, corpo: str) -> str:
    return f"{cabecalho(tipo, periodo)}\n\n{corpo.strip()}\n\n{RODAPE}"
