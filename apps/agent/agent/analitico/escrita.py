"""Ferramentas de escrita (CONFIRMABLE) do grafo analítico.

O `/mcp` é só de leitura. As escritas vão pelas rotas REST com o token delegado, e a API
confere de novo o papel e a área de quem grava. A política continua no grafo: a chamada para
no `portao` e só roda depois do "sim" da pessoa.

- `aprovar_checklists` (#40): `POST /checklists/{id}/aprovar`.
- `fixar_no_painel` e `criar_dashboard` (#107): `POST /dashboards/fixar` e `POST /dashboards`.
  O widget guarda a consulta (ferramenta + argumentos), não o número: o `fixar_no_painel` acha
  a consulta do cartão no histórico da conversa (`preparar`), antes do portão, para a pessoa
  confirmar sabendo o que vai para o painel.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from typing import Any

import httpx
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from pydantic import ValidationError

from agent.analitico.api import ApiDelegada, PerfilDelegado, ResultadoMcp
from agent.analitico.artefatos import VISUAIS_GRAFICO
from agent.backend.modelos import ChecklistSemana, normalizar_placa

PAPEIS_QUE_APROVAM = {"gestor_filial", "gestao_frota"}
# os do assistente (`PAPEIS_DASHBOARD` em @frota/domain › dashboards.ts)
PAPEIS_DASHBOARD = {"gestor_filial", "gestao_frota", "diretoria"}


class NaoPreparada(Exception):
    """A escrita não tem como seguir (ex.: o cartão não está na conversa). Nem vai ao portão."""

    def __init__(self, texto: str, categoria: str = "NOT_FOUND") -> None:
        super().__init__(texto)
        self.categoria = categoria


@dataclass(frozen=True)
class Escrita:
    nome: str
    titulo: str
    descricao: str
    esquema: dict[str, Any]
    permitida: Callable[[PerfilDelegado], bool]
    descrever: Callable[[dict[str, Any]], str]
    # (api, argumentos, id_mensagem, *, origem="whatsapp" | "web")
    executar: Callable[..., Awaitable[ResultadoMcp]]
    # (argumentos do modelo, mensagens da conversa) -> argumentos completos; NaoPreparada = erro.
    # Puro (só lê o estado): roda no portão e de novo na execução, com o mesmo resultado.
    preparar: Callable[[dict[str, Any], Sequence[BaseMessage]], dict[str, Any]] | None = None

    def para_modelo(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.nome,
                "description": self.descricao,
                "parameters": self.esquema,
            },
        }


def _placas(args: dict[str, Any]) -> list[str]:
    brutas = args.get("placas") or []
    if not isinstance(brutas, list):
        return []
    return list(dict.fromkeys(normalizar_placa(str(p)) for p in brutas if str(p).strip()))


def _juntar(itens: list[str]) -> str:
    return itens[0] if len(itens) == 1 else f"{', '.join(itens[:-1])} e {itens[-1]}"


def descrever_aprovacao(args: dict[str, Any]) -> str:
    placas = _placas(args)
    if not placas:
        return "Aprovar todos os checklists em aprovação da sua área (o veículo é liberado na hora)"
    alvo = "o checklist de " + _juntar(placas)
    return f"Aprovar {alvo} (o veículo é liberado na hora)"


async def executar_aprovacao(
    api: ApiDelegada, args: dict[str, Any], id_mensagem: str, *, origem: str = "whatsapp"
):
    try:
        linhas = [ChecklistSemana.model_validate(x) for x in await api.get("/checklists/semana")]
    except (httpx.HTTPError, ValidationError, TypeError) as exc:
        return ResultadoMcp(
            texto=f"[INTERNAL] Não consegui ler os checklists ({type(exc).__name__}). "
            "Nada foi aprovado. Avise a pessoa.",
            erro=True,
            categoria="INTERNAL",
        )
    em_aprovacao = {
        linha.placa: linha
        for linha in linhas
        if linha.status == "em_aprovacao" and linha.checklist_id
    }
    pedidas = _placas(args)
    fora = [p for p in pedidas if p not in em_aprovacao]
    if fora:
        return ResultadoMcp(
            texto=f"[NOT_FOUND] {_juntar(fora)} não tem checklist esperando aprovação na área "
            "desta pessoa. Nada foi aprovado.",
            erro=True,
            categoria="NOT_FOUND",
        )
    escolhidas = [em_aprovacao[p] for p in pedidas] if pedidas else list(em_aprovacao.values())
    if not escolhidas:
        return ResultadoMcp(texto="Não há checklist esperando aprovação. Nada foi gravado.")
    aprovados, repetidos, negados = [], [], []
    for i, linha in enumerate(escolhidas):
        corpo = {"origem": origem, "id_mensagem": f"{id_mensagem}:{i}"}
        try:
            await api.post(f"/checklists/{linha.checklist_id}/aprovar", corpo)
            aprovados.append(linha.placa)
        except httpx.HTTPStatusError as exc:
            codigo = exc.response.status_code
            (repetidos if codigo == 409 else negados).append(linha.placa)
    partes = []
    if aprovados:
        partes.append(f"Aprovado: {_juntar(aprovados)}. Liberado na hora.")
    if repetidos:
        partes.append(f"{_juntar(repetidos)} já tinha sido aprovado.")
    if negados:
        partes.append(f"Sem permissão para aprovar {_juntar(negados)}.")
    return ResultadoMcp(texto=" ".join(partes), erro=not aprovados and bool(negados))


APROVAR_CHECKLISTS = Escrita(
    nome="aprovar_checklists",
    titulo="Aprovar checklist",
    descricao=(
        "Aprova os checklists semanais em aprovação (entregues fora do prazo), o que libera o "
        "veículo na hora. Sem placas = todos da área da pessoa. A pessoa confirma antes de "
        "gravar: chame direto, sem pedir confirmação no texto."
    ),
    esquema={
        "type": "object",
        "properties": {
            "placas": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Placas a aprovar; vazio = todos em aprovação da área",
            }
        },
    },
    permitida=lambda perfil: perfil.papel in PAPEIS_QUE_APROVAM,
    descrever=descrever_aprovacao,
    executar=executar_aprovacao,
)

# --- dashboards (#107) ------------------------------------------------------------------------

# geram arquivo ou só trocam nome por id: não viram widget (FERRAMENTAS_FORA_DO_DASHBOARD)
FORA_DO_DASHBOARD = {"gerar_relatorio", "gerar_grafico", "opcoes_filtro"}
# ferramenta local que redesenha um cartão (#134): vale a consulta da fonte
MONTAR_GRAFICO = "montar_grafico"
KINDS_WIDGET = {"metric", "bars", "series", "report", "comparison", "list", "timeline"}
MAX_TITULO = 80
MAX_WIDGETS = 12


def _cortar(texto: Any, maximo: int = MAX_TITULO) -> str | None:
    t = " ".join(str(texto or "").split())
    if not t:
        return None
    return t if len(t) <= maximo else t[: maximo - 1].rstrip() + "…"


def cartoes_da_conversa(mensagens: Sequence[BaseMessage]) -> list[dict[str, Any]]:
    """Cartões que podem ir para o painel, na ordem: a consulta (ferramenta + argumentos) e o
    título de cada artefato. O `gerar_grafico` vale pela consulta que ele desenhou; o
    `montar_grafico` (#134), pela consulta da `fonte`, com o tipo de gráfico (`visual`), quando
    o formato é o mesmo (tabela que virou barras não vira widget de barras)."""
    pedidas: dict[str, tuple[str, dict[str, Any]]] = {}
    for m in mensagens:
        if isinstance(m, AIMessage):
            for c in m.tool_calls:
                if c.get("id"):
                    pedidas[c["id"]] = (c["name"], dict(c.get("args") or {}))
    cartoes: list[dict[str, Any]] = []
    por_id: dict[str, tuple[dict[str, Any], Any]] = {}
    for m in mensagens:
        if not isinstance(m, ToolMessage) or not isinstance(m.artifact, dict):
            continue
        if m.tool_call_id not in pedidas:
            continue
        nome, args = pedidas[m.tool_call_id]
        titulo = _cortar(m.artifact.get("title"))
        kind = m.artifact.get("kind")
        if nome == MONTAR_GRAFICO:
            origem = por_id.get(str(args.get("fonte") or ""))
            if origem is None or origem[1] != kind:
                continue
            cartao = {**origem[0], "tool_call_id": m.tool_call_id}
            cartao.pop("titulo", None)
            if titulo:
                cartao["titulo"] = titulo
            if m.artifact.get("visual"):
                cartao["visual"] = m.artifact["visual"]
            cartoes.append(cartao)
            por_id[m.tool_call_id] = (cartao, kind)
            continue
        if nome == "gerar_grafico" and isinstance(args.get("argumentos"), dict):
            nome, titulo = str(args.get("ferramenta") or ""), _cortar(args.get("titulo")) or titulo
            args = dict(args["argumentos"])
        elif nome in FORA_DO_DASHBOARD or kind not in KINDS_WIDGET:
            continue
        if nome and nome not in FORA_DO_DASHBOARD:
            cartao = {"tool_call_id": m.tool_call_id, "ferramenta": nome, "argumentos": args} | (
                {"titulo": titulo} if titulo else {}
            )
            cartoes.append(cartao)
            por_id[m.tool_call_id] = (cartao, kind)
    return cartoes


def preparar_fixacao(args: dict[str, Any], mensagens: Sequence[BaseMessage]) -> dict[str, Any]:
    cartoes = cartoes_da_conversa(mensagens)
    pedido = args.get("tool_call_id")
    if isinstance(pedido, str) and pedido.strip():
        cartao = next((c for c in cartoes if c["tool_call_id"] == pedido.strip()), None)
        if cartao is None:
            raise NaoPreparada(
                "Esse cartão não está nesta conversa. Chame de novo sem tool_call_id para usar o "
                "último cartão, ou consulte o dado antes. Nada foi gravado."
            )
    elif cartoes:
        cartao = cartoes[-1]
    else:
        raise NaoPreparada(
            "Ainda não há cartão nesta conversa para fixar. Consulte o dado primeiro. "
            "Nada foi gravado."
        )
    pronto = dict(cartao)
    titulo = _cortar(args.get("titulo"))
    if titulo:
        pronto["titulo"] = titulo
    dashboard = args.get("dashboard_id")
    if isinstance(dashboard, str) and dashboard.strip():
        pronto["dashboard_id"] = dashboard.strip()
    return pronto


def descrever_fixacao(args: dict[str, Any]) -> str:
    titulo = args.get("titulo") or "o último cartão"
    alvo = "no dashboard escolhido" if args.get("dashboard_id") else "no seu painel"
    nome = f"“{titulo}”" if args.get("titulo") else titulo
    return f"Fixar {nome} {alvo} (ele se atualiza sozinho com os dados de cada dia)"


def _mensagem_da_api(exc: httpx.HTTPStatusError) -> str:
    try:
        corpo = exc.response.json()
    except ValueError:
        corpo = None
    msg = corpo.get("message") if isinstance(corpo, dict) else None
    if isinstance(msg, list):
        msg = "; ".join(str(x) for x in msg)
    return str(msg) if msg else f"A API recusou ({exc.response.status_code})."


def _falha_http(exc: httpx.HTTPStatusError) -> ResultadoMcp:
    codigo = exc.response.status_code
    categoria = {400: "INVALID_INPUT", 403: "UNAUTHORIZED", 404: "NOT_FOUND", 409: "CONFLICT"}.get(
        codigo, "INVALID_INPUT" if codigo == 422 else "INTERNAL"
    )
    return ResultadoMcp(
        texto=f"[{categoria}] {_mensagem_da_api(exc)} Nada foi gravado.",
        erro=True,
        categoria=categoria,
    )


def _corpo_widget(w: dict[str, Any]) -> dict[str, Any]:
    corpo: dict[str, Any] = {
        "ferramenta": str(w.get("ferramenta") or ""),
        "argumentos": w.get("argumentos") if isinstance(w.get("argumentos"), dict) else {},
    }
    titulo = _cortar(w.get("titulo"))
    if titulo:
        corpo["titulo"] = titulo
    if w.get("visual") in VISUAIS_GRAFICO:
        corpo["visual"] = w["visual"]
    return corpo


async def executar_fixacao(
    api: ApiDelegada, args: dict[str, Any], id_mensagem: str, *, origem: str = "whatsapp"
):
    corpo = _corpo_widget(args)
    if args.get("dashboard_id"):
        corpo["dashboard_id"] = args["dashboard_id"]
    try:
        r = await api.post("/dashboards/fixar", corpo)
    except httpx.HTTPStatusError as exc:
        return _falha_http(exc)
    nome = ((r or {}).get("dashboard") or {}).get("nome") or "seu painel"
    return ResultadoMcp(
        texto=f"Fixado no dashboard “{nome}”. Ele fica em Dashboards, no menu Painel, e se "
        "atualiza a cada abertura."
    )


FIXAR_NO_PAINEL = Escrita(
    nome="fixar_no_painel",
    titulo="Fixar no painel",
    descricao=(
        "Fixa um cartão desta conversa num dashboard da pessoa. O painel guarda a consulta e "
        "se atualiza sozinho. Sem tool_call_id = o último cartão; sem dashboard_id = o "
        "dashboard mais recente da pessoa (ou um 'Meu painel' novo). A pessoa confirma antes "
        "de gravar: chame direto."
    ),
    esquema={
        "type": "object",
        "properties": {
            "tool_call_id": {
                "type": "string",
                "description": "Id da chamada de ferramenta que gerou o cartão; vazio = o último",
            },
            "dashboard_id": {
                "type": "string",
                "description": "Dashboard de destino; vazio = o mais recente da pessoa",
            },
            "titulo": {"type": "string", "description": "Título do widget (até 80 caracteres)"},
        },
    },
    permitida=lambda perfil: perfil.papel in PAPEIS_DASHBOARD,
    descrever=descrever_fixacao,
    executar=executar_fixacao,
    preparar=preparar_fixacao,
)


def _widgets(args: dict[str, Any]) -> list[dict[str, Any]]:
    brutos = args.get("widgets")
    if not isinstance(brutos, list):
        return []
    return [_corpo_widget(w) for w in brutos if isinstance(w, dict) and w.get("ferramenta")]


def preparar_dashboard(args: dict[str, Any], _: Sequence[BaseMessage]) -> dict[str, Any]:
    nome = _cortar(args.get("nome"), 60)
    widgets = _widgets(args)
    if not nome:
        raise NaoPreparada("Informe o nome do dashboard. Nada foi gravado.", "INVALID_INPUT")
    if not widgets:
        raise NaoPreparada(
            "Proponha ao menos um widget (ferramenta, argumentos e título). Nada foi gravado.",
            "INVALID_INPUT",
        )
    if len(widgets) > MAX_WIDGETS:
        raise NaoPreparada(
            f"No máximo {MAX_WIDGETS} widgets de uma vez. Nada foi gravado.", "INVALID_INPUT"
        )
    return {"nome": nome, "widgets": widgets}


def descrever_dashboard(args: dict[str, Any]) -> str:
    widgets = args.get("widgets") or []
    titulos = [str(w.get("titulo") or w.get("ferramenta")) for w in widgets]
    n = len(titulos)
    lista = _juntar(titulos) if titulos else "nenhum widget"
    return f"Criar o dashboard “{args.get('nome')}” com {n} widget{'s' if n != 1 else ''}: {lista}"


async def executar_dashboard(
    api: ApiDelegada, args: dict[str, Any], id_mensagem: str, *, origem: str = "whatsapp"
):
    try:
        r = await api.post("/dashboards", {"nome": args["nome"], "widgets": args["widgets"]})
    except httpx.HTTPStatusError as exc:
        return _falha_http(exc)
    n = len((r or {}).get("widgets") or args["widgets"])
    return ResultadoMcp(
        texto=f"Dashboard “{(r or {}).get('nome') or args['nome']}” criado com {n} "
        f"widget{'s' if n != 1 else ''}. Ele fica em Dashboards, no menu Painel."
    )


CRIAR_DASHBOARD = Escrita(
    nome="criar_dashboard",
    titulo="Criar dashboard",
    descricao=(
        "Cria um dashboard salvo com widgets. Cada widget é uma consulta de leitura (o nome da "
        "ferramenta e os argumentos que você usaria nela) e se atualiza sozinho; sem de/ate, "
        "acompanha o mês atual. Use quando pedirem para montar um painel ou dashboard. Não "
        "use gerar_relatorio, gerar_grafico nem opcoes_filtro como widget. A pessoa confirma "
        "antes de gravar: chame direto."
    ),
    esquema={
        "type": "object",
        "properties": {
            "nome": {"type": "string", "description": "Nome do dashboard (até 60 caracteres)"},
            "widgets": {
                "type": "array",
                "minItems": 1,
                "maxItems": MAX_WIDGETS,
                "items": {
                    "type": "object",
                    "properties": {
                        "ferramenta": {"type": "string", "description": "Ferramenta de leitura"},
                        "argumentos": {
                            "type": "object",
                            "description": "Argumentos da ferramenta (snake_case)",
                        },
                        "titulo": {"type": "string", "description": "Título do widget"},
                    },
                    "required": ["ferramenta", "titulo"],
                },
            },
        },
        "required": ["nome", "widgets"],
    },
    permitida=lambda perfil: perfil.papel in PAPEIS_DASHBOARD,
    descrever=descrever_dashboard,
    executar=executar_dashboard,
    preparar=preparar_dashboard,
)

ESCRITAS: tuple[Escrita, ...] = (APROVAR_CHECKLISTS, FIXAR_NO_PAINEL, CRIAR_DASHBOARD)
