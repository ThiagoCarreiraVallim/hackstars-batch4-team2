"""Canal WhatsApp do grafo analítico: texto curto com *negrito*, números em pt-BR.

Cada formato de artefato vira um bloco (um balão, separado por linha em branco):
- metric: uma linha;
- bars: as 5 maiores; series: os 5 pontos mais recentes; com "Ver mais no sistema";
- report: até 10 linhas; list e timeline: até 10 itens; comparison: todos os itens;
- file: vai como anexo (`enviar_arquivo`: documento para XLSX/PDF, imagem para PNG, #102);
  se o anexo não sair, o link entra no texto.
O texto inteiro fica em até 900 caracteres: bloco que não cabe sai e o fim diz "Ver mais".
"""

from __future__ import annotations

import logging
from typing import Any

from agent.analitico.canal import EnviadorMidia
from agent.core.formato import para_whatsapp, reais

log = logging.getLogger(__name__)

LIMITE = 900
TOP = 5
MAX_LINHAS = 10
VER_MAIS = "Ver mais no sistema."
CONTINUAR = "Quer que eu continue?"
MESES = "jan fev mar abr mai jun jul ago set out nov dez".split()


def numero_br(valor: float, casas: int = 2) -> str:
    """1234.5 -> '1.234,5'; 12.0 -> '12' (sem zeros à direita)."""
    texto = f"{valor:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    if "," in texto:
        texto = texto.rstrip("0").rstrip(",")
    return texto


def valor_br(valor: Any, unidade: str | None) -> str:
    if valor is None:
        return "—"
    if isinstance(valor, bool) or not isinstance(valor, int | float):
        return str(valor)
    if unidade == "centavos":
        return reais(valor / 100)
    if unidade == "centavos_por_litro":
        return f"{reais(valor / 100)}/L"
    sufixos = {
        "litros": " L",
        "km": " km",
        "km_por_litro": " km/L",
        "percentual": "%",
        "pontos": " pontos",
    }
    n = numero_br(valor, 0 if unidade == "km" else 2)
    if unidade == "dias":
        return f"{n} dia" if valor == 1 else f"{n} dias"
    return n + sufixos.get(unidade or "", "")


def data_br(x: str) -> str:
    """'2026-10' -> 'out/2026'; '2026-10-05' -> '05/10/2026'; ISO com hora -> '05/10 14:30'."""
    partes = x[:10].split("-")
    if len(partes) == 2 and all(p.isdigit() for p in partes):
        return f"{MESES[int(partes[1]) - 1]}/{partes[0]}"
    if len(partes) == 3 and all(p.isdigit() for p in partes):
        dia = f"{partes[2]}/{partes[1]}"
        return f"{dia} {x[11:16]}" if len(x) > 10 and x[10] == "T" else f"{dia}/{partes[0]}"
    return x


def _titulo(a: dict[str, Any]) -> str:
    titulo = f"*{a.get('title') or 'Resultado'}*"
    periodo = a.get("period")
    if isinstance(periodo, dict) and periodo.get("from"):
        de, ate = data_br(str(periodo["from"])), data_br(str(periodo.get("to") or ""))
        titulo += f" ({de})" if de == ate or not ate else f" ({de} a {ate})"
    return titulo


def _rotulo(item: dict[str, Any]) -> str:
    serie = item.get("series")
    return f"{item.get('label')} ({serie})" if serie else str(item.get("label"))


def bloco_metric(a: dict[str, Any]) -> str:
    linha = f"{_titulo(a)}: *{valor_br(a.get('value'), a.get('unit'))}*"
    change = a.get("change")
    if isinstance(change, dict) and isinstance(change.get("value"), int | float):
        sinal = "+" if change["value"] > 0 else ""
        linha += (
            f" ({sinal}{valor_br(change['value'], change.get('unit'))} {change.get('label', '')})"
        )
    return linha.rstrip()


def bloco_bars(a: dict[str, Any]) -> str:
    barras = sorted(
        (b for b in a.get("bars") or [] if isinstance(b, dict)),
        key=lambda b: b.get("value") or 0,
        reverse=True,
    )
    linhas = [_titulo(a)]
    linhas += [
        f"{i}. {_rotulo(b)}: {valor_br(b.get('value'), a.get('unit'))}"
        for i, b in enumerate(barras[:TOP], 1)
    ]
    if len(barras) > TOP:
        linhas.append(VER_MAIS)
    return "\n".join(linhas)


def bloco_series(a: dict[str, Any]) -> str:
    pontos = [p for p in a.get("points") or [] if isinstance(p, dict)]
    recentes = sorted(pontos, key=lambda p: str(p.get("x")))[-TOP:]
    linhas = [_titulo(a)]
    linhas += [
        f"• {data_br(str(p.get('x')))}"
        + (f" ({p['series']})" if p.get("series") else "")
        + f": {valor_br(p.get('value'), a.get('unit'))}"
        for p in recentes
    ]
    if len(pontos) > TOP:
        linhas.append(VER_MAIS)
    return "\n".join(linhas)


def _celula(valor: Any, unidade: str | None) -> str:
    if isinstance(valor, bool):
        return "sim" if valor else "não"
    return valor_br(valor, unidade)


def _campos(linha: dict[str, Any], colunas: list[dict[str, Any]]) -> str:
    return " · ".join(
        f"{c.get('label')} {_celula(linha.get(c['key']), c.get('unit'))}"
        for c in colunas
        if linha.get(c["key"]) is not None
    )


def _linha_report(linha: dict[str, Any], colunas: list[dict[str, Any]]) -> str:
    primeira, *resto = colunas
    campos = _campos(linha, resto)
    rotulo = _celula(linha.get(primeira["key"]), primeira.get("unit"))
    return f"• {rotulo}" + (f": {campos}" if campos else "")


def bloco_report(a: dict[str, Any]) -> str:
    colunas = [c for c in a.get("columns") or [] if isinstance(c, dict) and c.get("key")]
    linhas_brutas = [r for r in a.get("rows") or [] if isinstance(r, dict)]
    if not colunas:
        return _titulo(a)
    linhas = [_titulo(a)]
    linhas += [_linha_report(r, colunas) for r in linhas_brutas[:MAX_LINHAS]]
    if not linhas_brutas:
        linhas.append("Nenhum registro no período.")
    totais = a.get("totals")
    if isinstance(totais, dict):
        linhas.append(f"*Total*: {_campos(totais, colunas[1:])}")
    total = a.get("total") if isinstance(a.get("total"), int) else len(linhas_brutas)
    if total > MAX_LINHAS or len(linhas_brutas) > MAX_LINHAS:
        linhas.append(VER_MAIS)
    return "\n".join(linhas)


def bloco_list(a: dict[str, Any]) -> str:
    itens = [i for i in a.get("items") or [] if isinstance(i, dict)]
    linhas = [_titulo(a) + (f" · {a['subtitle']}" if a.get("subtitle") else "")]
    for item in itens[:MAX_LINHAS]:
        linha = f"• *{item.get('title')}*"
        if item.get("status"):
            linha += f" ({item['status']})"
        if item.get("subtitle"):
            linha += f" · {item['subtitle']}"
        linhas.append(linha)
    if not itens:
        linhas.append("Nada encontrado.")
    total = a.get("total") if isinstance(a.get("total"), int) else len(itens)
    resto = max(total, len(itens)) - min(len(itens), MAX_LINHAS)
    if resto > 0:
        linhas.append(f"e mais {resto}. {VER_MAIS}")
    return "\n".join(linhas)


def bloco_comparison(a: dict[str, Any]) -> str:
    linhas = [_titulo(a)]
    linhas += [
        f"• {i.get('label')}: {valor_br(i.get('value'), a.get('unit'))}"
        for i in a.get("items") or []
        if isinstance(i, dict)
    ]
    return "\n".join(linhas)


def bloco_timeline(a: dict[str, Any]) -> str:
    eventos = [e for e in a.get("events") or [] if isinstance(e, dict)]
    linhas = [_titulo(a)]
    linhas += [f"• {data_br(str(e.get('at')))} · {e.get('text')}" for e in eventos[:MAX_LINHAS]]
    if len(eventos) > MAX_LINHAS:
        linhas.append(VER_MAIS)
    return "\n".join(linhas)


def _cortar(texto: str, limite: int) -> str:
    if len(texto) <= limite:
        return texto
    corte = max(texto.rfind(". ", 0, limite - 1), texto.rfind("\n", 0, limite - 1))
    return (texto[: corte + 1] if corte > limite // 2 else texto[: limite - 1]).rstrip() + "…"


class CanalWhatsApp:
    nome = "whatsapp"

    def __init__(self, limite: int = LIMITE, enviador: EnviadorMidia | None = None) -> None:
        self.limite = limite
        self.enviador = enviador

    def bloco(self, a: dict[str, Any]) -> str | None:
        kind = a.get("kind")
        if kind == "file":
            return link_arquivo(a)
        desenhar = {
            "metric": bloco_metric,
            "bars": bloco_bars,
            "series": bloco_series,
            "report": bloco_report,
            "list": bloco_list,
            "comparison": bloco_comparison,
            "timeline": bloco_timeline,
        }.get(str(kind))
        return desenhar(a) if desenhar else None

    def renderizar_resposta(
        self, texto: str, artefatos: list[dict[str, Any]], *, parcial: bool = False
    ) -> str:
        fim = f"\n\n{CONTINUAR}" if parcial else ""
        espaco = self.limite - len(fim)
        saida = _cortar(para_whatsapp(texto), espaco)
        cortou = False
        for a in artefatos:
            bloco = self.bloco(a)
            if not bloco:
                continue
            junto = f"{saida}\n\n{bloco}" if saida else bloco
            if len(junto) > espaco - len(VER_MAIS) - 2:
                cortou = True
                break
            saida = junto
        if cortou and not saida.endswith(VER_MAIS):
            saida += f"\n\n{VER_MAIS}"
        return saida + fim

    def pedir_confirmacao(self, acoes: list[dict[str, Any]]) -> str:
        resumos = [str(a.get("resumo") or a.get("titulo") or a.get("ferramenta")) for a in acoes]
        if len(resumos) == 1:
            pergunta = f"{resumos[0]}. Confirma?"
        else:
            pergunta = "Confirma estas ações?\n" + "\n".join(f"• {r}" for r in resumos)
        return f"{pergunta}\n\nResponda *sim* ou *não*."

    async def enviar_arquivo(self, destino: str, arquivo: dict[str, Any]) -> bool:
        """Relatório (XLSX/PDF) como documento e gráfico (PNG) como imagem, pela Evolution
        (`sendMedia`), com legenda curta. A Evolution baixa o arquivo pela URL temporária.
        Sem enviador ou se a Evolution falhar: False, e o texto leva o link."""
        url = arquivo.get("url")
        if self.enviador is None or not isinstance(url, str) or not url:
            return False
        mimetype = str(arquivo.get("mimetype") or "application/octet-stream")
        try:
            await self.enviador.enviar_midia(
                destino,
                mediatype="image" if mimetype.startswith("image/") else "document",
                mimetype=mimetype,
                media=url,
                nome=str(arquivo.get("name") or "arquivo"),
                legenda=legenda_arquivo(arquivo),
            )
        except Exception as exc:  # o link no texto ainda entrega o arquivo
            log.warning("arquivo nao enviado erro=%s", type(exc).__name__)
            return False
        return True


def legenda_arquivo(a: dict[str, Any]) -> str:
    """Título e período em uma linha; o recorte na segunda (até 200 caracteres)."""
    linhas = [_titulo(a)]
    if a.get("subtitle"):
        linhas.append(str(a["subtitle"]))
    return _cortar("\n".join(linhas), 200)


def link_arquivo(a: dict[str, Any]) -> str:
    """Quando o anexo não sai: o link (vale por 15 minutos)."""
    return f"📎 *{a.get('name') or 'arquivo'}*: {a.get('url')}"
