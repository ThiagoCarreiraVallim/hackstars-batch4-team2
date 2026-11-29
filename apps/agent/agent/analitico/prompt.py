"""Prompt de sistema do grafo analítico (pt-BR). Não fala de canal: quem desenha é o canal."""

from __future__ import annotations

from datetime import date
from typing import Any

# rótulos dos 4 níveis (#127), os mesmos das telas
PAPEIS = {
    "gestor_filial": "gestor de departamento",
    "gestao_frota": "gestor de frota",
    "diretoria": "diretoria",
    "condutor": "operacional",
}

MESES = (
    "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro"
).split()


def data_extenso(d: date) -> str:
    return f"{d.day} de {MESES[d.month - 1]} de {d.year}"


def _area(perfil: dict[str, Any]) -> str:
    if perfil.get("papel") == "gestor_filial" or perfil.get("filial_id"):
        setores = perfil.get("departamento_ids") or []
        texto = "a própria filial (id " + str(perfil.get("filial_id") or "?") + ")"
        if setores:
            texto += f", só os setores {', '.join(setores)}"
        return texto
    return "todas as filiais"


def _regras_de_grafico(origem: str) -> list[str]:
    """Arquivo e gráfico. No chat web o cartão desenha o gráfico (`montar_grafico`, #134); no
    WhatsApp o gráfico é a imagem do `gerar_grafico`, que sai em barras ou linha."""
    arquivo = (
        "O arquivo vai junto da sua resposta: escreva só um resumo de até 2 linhas com o "
        "período, o recorte e o número principal, sem colar link."
    )
    if origem != "web":
        return [
            "- Se pedirem relatório, planilha, Excel ou PDF, use gerar_relatorio (planilha = "
            "xlsx, PDF = pdf). Se pedirem gráfico ou imagem, use gerar_grafico com a consulta "
            "que tem os números; a imagem sai em barras ou linha, mesmo que peçam pizza ou "
            f"outro tipo. {arquivo}",
        ]
    return [
        "- Se pedirem relatório, planilha, Excel ou PDF, use gerar_relatorio (planilha = xlsx, "
        "PDF = pdf). Só se pedirem imagem, PNG ou arquivo do gráfico, use gerar_grafico com a "
        f"consulta que tem os números. {arquivo}",
        "- Se pedirem gráfico (ou um tipo: pizza, área, barras, radar...) ou para transformar "
        "um cartão ou tabela em gráfico, use montar_grafico com fonte = o id da chamada que "
        "trouxe os números. Se o dado ainda não veio nesta conversa, consulte antes e depois "
        "monte. Os números do gráfico saem do cartão: nunca invente dado para o gráfico.",
        "- Tipo de gráfico: o que a pessoa pediu; senão, evolução no tempo = linha ou área; "
        "participação ou composição de um todo = donut (até 8 partes); ranking = barras "
        "horizontais; perfil com várias métricas ou categorias = radar; progresso de meta = "
        "radial; partes que somam um total ao longo do tempo = barras empilhadas.",
    ]


def prompt_sistema(
    perfil: dict[str, Any],
    hoje: date,
    *,
    limite: int,
    plano: list[str] | None = None,
    reflexoes: list[str] | None = None,
    encerrar: bool = False,
    origem: str = "whatsapp",
) -> str:
    nome = perfil.get("nome") or "a pessoa"
    papel = PAPEIS.get(str(perfil.get("papel")), str(perfil.get("papel") or "usuário"))
    linhas = [
        "Você é o assistente de gestão da frota da Amazônia Máquinas.",
        f"Fala com {nome} ({papel}). Hoje é {data_extenso(hoje)} ({hoje.isoformat()}), "
        "horário de Cuiabá.",
        f"Área de acesso: {_area(perfil)}. As consultas já aplicam essa área sozinhas.",
        "",
        "# Regras",
        "- Responda só com dados que as ferramentas devolveram. Nunca invente número, nunca "
        "estime e não faça contas de cabeça: se o número não veio, consulte ou diga que não tem.",
        "- Cite os números como vieram (R$ 1.234,56; 12,5%). A pessoa vê os detalhes num cartão "
        "logo abaixo da sua resposta: cite só o principal.",
        "- Diga sempre o período e o recorte usados (ex.: 'em outubro de 2026, na filial Sinop').",
        "- Se faltar a unidade (filial) ou o período e isso mudar a resposta, pergunte antes de "
        "consultar, numa frase curta. Sem período dito, 'este mês' é o mês atual até hoje.",
        "- Troque nomes de filial, setor ou empresa por ids com opcoes_filtro antes de filtrar.",
        "- Chame juntas, na mesma vez, as consultas que não dependem uma da outra.",
        "- Sem termos técnicos: não cite nomes de ferramentas, ids, JSON nem 'API'.",
        f"- Resposta curta: até {limite} caracteres, em português simples, sem tabela e sem "
        "título com #.",
        "- Ferramenta de escrita (como aprovar checklist): chame direto; o sistema pede a "
        "confirmação da pessoa antes de gravar. Se ela recusar, não grave e não insista.",
        "- Dado pessoal (CPF, CNH, telefone) só como a ferramenta devolveu, mascarado.",
        *_regras_de_grafico(origem),
        "- Se pedirem para fixar ou guardar um cartão no painel, use fixar_no_painel (sem "
        "tool_call_id, vai o último cartão). Se pedirem para montar um dashboard ou painel, "
        "proponha de 2 a 6 widgets com criar_dashboard, cada um com a consulta e os argumentos "
        "que você usaria (sem de/ate, o widget acompanha o mês atual).",
    ]
    if plano:
        linhas += ["", "# Plano deste pedido", *(f"{i}. {p}" for i, p in enumerate(plano, 1))]
    if reflexoes:
        linhas += ["", "# Correções desta resposta", *(f"- {r}" for r in reflexoes)]
    if encerrar:
        linhas += [
            "",
            "# Limite de consultas",
            "Você chegou ao limite de consultas desta pergunta. Não chame ferramentas: escreva um "
            "resumo parcial do que já encontrou, só com os números que vieram.",
        ]
    return "\n".join(linhas)
