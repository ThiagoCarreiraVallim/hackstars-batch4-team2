"""O `/mcp` do cenário: o catálogo de verdade (snapshot do `tools/list`) e respostas montadas
com os dados simulados de `dados.py`, sem rede e sem banco.

- `tools/list`: `eval/analitico/catalogo.json`, gerado pelo teste
  `apps/api/src/mcp/catalogo-eval.test.ts`, filtrado pelo papel como a API faz.
- `tools/call`: valida os argumentos pelo `inputSchema` (como o zod da API), aplica o C4
  (filial e setores de quem pergunta) e devolve o resumo curto + o artefato no formato do
  `/mcp`. Ferramenta fora do papel = erro de protocolo (-32602), como na API.
- `gerar_relatorio` e `gerar_grafico` (#102): montam o artefato `file` como a API (nome,
  mimetype, período, recorte e o resumo da consulta de base), com um link `.invalid` que não
  existe. 🔴 Nenhum arquivo é gerado nem enviado para o storage.
- REST do checklist semanal (`GET /checklists/semana`, `POST /checklists/{id}/aprovar`) para
  a escrita confirmável. 🔴 Nada é gravado: a escrita fica só registrada em `escritas`.
"""

from __future__ import annotations

import json
import re
import unicodedata
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from agent.analitico.api import FerramentaMcp, PerfilDelegado, ResultadoMcp, ferramenta_de
from agent.eval.analitico import dados as d
from agent.eval.analitico.dados import Filial, Veiculo

PASTA = Path(__file__).resolve().parents[3] / "eval" / "analitico"
CATALOGO_JSON = PASTA / "catalogo.json"
# quem vê dado pessoal sem máscara (`dados_pessoais:ler` em packages/auth/src/rbac.ts)
PAPEIS_DADOS_PESSOAIS = {"gestao_frota"}

DICA = {
    "INVALID_INPUT": "Corrija os argumentos indicados e chame a ferramenta de novo.",
    "NOT_FOUND": "Não existe ou está fora da área desta pessoa. Confira o id com "
    "buscar_veiculo ou opcoes_filtro.",
    "UNAUTHORIZED": "Esta pessoa não tem permissão para esta consulta. Explique isso a ela.",
}
ROTULO_CATEGORIA = {"combustivel": "Combustível", "manutencao": "Manutenção", "locacao": "Locação"}
ROTULO_SEMANA = {
    "entregue": "entregue",
    "pendente": "pendente",
    "vence_24h": "vence em 24 h",
    "em_aprovacao": "em aprovação",
    "bloqueado": "bloqueado",
}
TOM_SEMANA = {
    "entregue": "ok",
    "pendente": "neutro",
    "vence_24h": "alerta",
    "em_aprovacao": "alerta",
    "bloqueado": "critico",
}
TOM_SITUACAO = {"ativo": "ok", "manutencao": "alerta", "bloqueado": "critico"}
ROTULO_ETAPA = {
    "novo": "Novo",
    "em_tratamento": "Em tratamento",
    "resolvido": "Resolvido",
    "cancelado": "Cancelado",
}
ROTULO_CRLV = {"em_dia": "em dia", "vence_em_breve": "vence em breve", "vencido": "vencido"}
ROTULO_FECHAMENTO = {
    "coletando": "coletando",
    "em_revisao": "em revisão",
    "pronto": "pronto",
    "assinado": "assinado",
    "enviado": "enviado",
}
COMBUSTIVEIS = ("diesel", "gasolina", "etanol")


class ErroFerramenta(Exception):
    def __init__(self, categoria: str, mensagem: str) -> None:
        super().__init__(mensagem)
        self.categoria = categoria
        self.mensagem = mensagem


@dataclass
class Chamada:
    nome: str
    argumentos: dict[str, Any]
    texto: str
    artefato: dict[str, Any] | None
    erro: bool


# --- formatação igual à da API (pt-BR) ------------------------------------------------------


def numero(n: float, casas: int = 0) -> str:
    texto = f"{n:,.{casas}f}"
    return texto.replace(",", "X").replace(".", ",").replace("X", ".")


def reais(centavos: int) -> str:
    return f"R$ {numero(centavos / 100, 2)}"


def mes_br(mes: str) -> str:
    return f"{mes[5:7]}/{mes[:4]}"


def periodo_br(de: str, ate: str) -> str:
    return mes_br(de) if de == ate else f"{mes_br(de)} a {mes_br(ate)}"


def dia_br(dia: str) -> str:
    return f"{dia[8:10]}/{dia[5:7]}/{dia[:4]}"


def sem_acento(texto: str) -> str:
    sem = unicodedata.normalize("NFD", texto.casefold())
    return "".join(c for c in sem if not unicodedata.combining(c))


def mascarar_celular(numero_e164: str) -> str:
    """'5566999990001' -> '(66) •••••-0001' (como `mascararCelular` do packages/auth)."""
    resto = numero_e164[4:]
    return f"({numero_e164[2:4]}) {'•' * (len(resto) - 4)}-{resto[-4:]}"


def formatar_celular(numero_e164: str) -> str:
    resto = numero_e164[4:]
    return f"({numero_e164[2:4]}) {resto[:-4]}-{resto[-4:]}"


# --- período: as mesmas regras do `resolverPeriodo` da API -----------------------------------


def mes_de(dia: date) -> str:
    return dia.isoformat()[:7]


def resolver_periodo(args: dict[str, Any], hoje: date = d.HOJE) -> tuple[str, str]:
    """Sem `ate`: o mês atual (ou `de`, se `de` for depois dele); sem `de`: o próprio `ate`."""
    atual = mes_de(hoje)
    de = args.get("de")
    ate = args.get("ate") or (de if de and de > atual else atual)
    return de or ate, ate


def meses_entre(de: str, ate: str) -> list[str]:
    ano, mes = int(de[:4]), int(de[5:7])
    saida: list[str] = []
    while f"{ano:04d}-{mes:02d}" <= ate and len(saida) < 36:
        saida.append(f"{ano:04d}-{mes:02d}")
        ano, mes = (ano + 1, 1) if mes == 12 else (ano, mes + 1)
    return saida


def mes_anterior(hoje: date = d.HOJE) -> str:
    return mes_de(hoje.replace(day=1) - timedelta(days=1))


# --- validação do inputSchema (o subconjunto que o catálogo usa) -----------------------------


def validar(esquema: dict[str, Any], args: Any) -> list[str]:
    if not isinstance(args, dict):
        return ["(argumentos): esperado um objeto"]
    erros = [f"{n}: obrigatório" for n in esquema.get("required") or [] if args.get(n) is None]
    for nome, regra in (esquema.get("properties") or {}).items():
        if nome not in args or args[nome] is None:
            continue
        v = args[nome]
        tipo = regra.get("type")
        ok_tipo = {
            "string": isinstance(v, str),
            "boolean": isinstance(v, bool),
            "integer": isinstance(v, int) and not isinstance(v, bool),
            "number": isinstance(v, int | float) and not isinstance(v, bool),
            "array": isinstance(v, list),
            "object": isinstance(v, dict),
        }.get(tipo, True)
        if not ok_tipo:
            erros.append(f"{nome}: esperado {tipo}")
            continue
        if "enum" in regra and v not in regra["enum"]:
            erros.append(f"{nome}: use um de {', '.join(map(str, regra['enum']))}")
        if isinstance(v, str):
            if regra.get("format") == "uuid" and not re.fullmatch(regra.get("pattern", ".*"), v):
                erros.append(f"{nome}: id inválido")
            elif "pattern" in regra and not re.search(regra["pattern"], v):
                erros.append(f"{nome}: formato inválido")
            if len(v) < regra.get("minLength", 0) or len(v) > regra.get("maxLength", 10**6):
                erros.append(f"{nome}: tamanho inválido")
        if isinstance(v, int | float) and not isinstance(v, bool):
            if v < regra.get("minimum", float("-inf")) or v > regra.get("maximum", float("inf")):
                erros.append(f"{nome}: fora do intervalo")
        if isinstance(v, dict) and "properties" in regra:
            erros += [f"{nome}.{e}" for e in validar(regra, v)]
    return erros


def _dia_valido(v: Any) -> bool:
    try:
        date.fromisoformat(str(v))
    except ValueError:
        return False
    return True


# --- catálogo ---------------------------------------------------------------------------------


@dataclass(frozen=True)
class Catalogo:
    ferramentas: list[dict[str, Any]]
    por_papel: dict[str, list[str]]

    @classmethod
    def carregar(cls, caminho: Path = CATALOGO_JSON) -> Catalogo:
        bruto = json.loads(caminho.read_text(encoding="utf-8"))
        return cls(ferramentas=bruto["ferramentas"], por_papel=bruto["por_papel"])

    def do_papel(self, papel: str | None) -> list[dict[str, Any]]:
        nomes = set(self.por_papel.get(papel or "", []))
        return [f for f in self.ferramentas if f["name"] in nomes]

    def esquema(self, nome: str) -> dict[str, Any]:
        return next(f["inputSchema"] for f in self.ferramentas if f["name"] == nome)


# --- o cenário ----------------------------------------------------------------------------------


@dataclass
class Cenario:
    """`ApiDelegada` do cenário, com a identidade de quem pergunta."""

    perfil: PerfilDelegado
    catalogo: Catalogo = field(default_factory=Catalogo.carregar)
    hoje: date = d.HOJE
    chamadas: list[Chamada] = field(default_factory=list)
    escritas: list[tuple[str, dict[str, Any]]] = field(default_factory=list)
    leituras_rest: list[str] = field(default_factory=list)

    # -- área (C4) --

    @property
    def dados_pessoais(self) -> bool:
        return self.perfil.papel in PAPEIS_DADOS_PESSOAIS

    def filial_visivel(self, f: Filial) -> bool:
        return not self.perfil.filial_id or f.id == self.perfil.filial_id

    def setor_visivel(self, setor: str) -> bool:
        return not self.perfil.departamento_ids or setor in self.perfil.departamento_ids

    def visivel(self, f: Filial, setor: str = d.SERVICOS) -> bool:
        return self.filial_visivel(f) and self.setor_visivel(setor)

    def no_filtro(self, args: dict[str, Any], f: Filial, setor: str = d.SERVICOS) -> bool:
        """Visível para a pessoa e dentro dos filtros pedidos (empresa, filial, setor)."""
        if not self.visivel(f, setor):
            return False
        if args.get("empresa_id") and args["empresa_id"] != d.EMPRESA["id"]:
            return False
        if args.get("filial_id") and args["filial_id"] != f.id:
            return False
        return not (args.get("departamento_id") and args["departamento_id"] != setor)

    def veiculos(self, args: dict[str, Any] | None = None) -> list[Veiculo]:
        return [v for v in d.VEICULOS if self.no_filtro(args or {}, v.filial, v.setor)]

    def veiculo(self, args: dict[str, Any]) -> Veiculo:
        placa = re.sub(r"[^A-Z0-9]", "", str(args.get("placa") or "").upper())
        alvo = args.get("veiculo_id")
        for v in self.veiculos():
            if (alvo and v.id == alvo) or (placa and v.placa == placa):
                return v
        raise ErroFerramenta("NOT_FOUND", "Veículo não encontrado.")

    # -- ApiDelegada --

    async def listar_ferramentas(self) -> list[FerramentaMcp]:
        return [f for b in self.catalogo.do_papel(self.perfil.papel) if (f := ferramenta_de(b))]

    async def chamar_ferramenta(self, nome: str, argumentos: dict[str, Any]) -> ResultadoMcp:
        resultado = self._chamar(nome, dict(argumentos or {}))
        self.chamadas.append(
            Chamada(
                nome, dict(argumentos or {}), resultado.texto, resultado.artefato, resultado.erro
            )
        )
        return resultado

    def _chamar(self, nome: str, args: dict[str, Any]) -> ResultadoMcp:
        if nome not in self.catalogo.por_papel.get(self.perfil.papel or "", []):
            # -32602 no JSON-RPC: a `ApiDelegadaHttp` traduz assim
            return ResultadoMcp(
                texto=f"[INVALID_INPUT] Ferramenta desconhecida: {nome}",
                erro=True,
                categoria="INVALID_INPUT",
            )
        problemas = validar(self.catalogo.esquema(nome), args)
        try:
            if problemas:
                raise ErroFerramenta("INVALID_INPUT", "; ".join(problemas))
            resumo, artefato = FERRAMENTAS[nome](self, args)
        except ErroFerramenta as e:
            texto = f"[{e.categoria}] {e.mensagem}\n{DICA.get(e.categoria, '')}".strip()
            return ResultadoMcp(texto=texto, erro=True, categoria=e.categoria)
        return ResultadoMcp(texto=resumo[:600], artefato=artefato)

    async def get(self, caminho: str, params: dict[str, Any] | None = None) -> Any:
        self.leituras_rest.append(caminho)
        if caminho != "/checklists/semana":
            raise ErroFerramenta("NOT_FOUND", caminho)
        return [_linha_semana(self, v) for v in self.veiculos()]

    async def post(self, caminho: str, corpo: dict[str, Any]) -> Any:
        self.escritas.append((caminho, dict(corpo)))
        return {"ok": True}

    async def aclose(self) -> None:
        return None

    # -- para os checks de vazamento --

    def fora_da_area(self) -> list[str]:
        """Placas, condutores e quantias que só existem fora da área desta pessoa."""
        if not self.perfil.filial_id and not self.perfil.departamento_ids:
            return []
        termos: set[str] = set()
        dentro = {v.placa for v in self.veiculos()}
        nomes_dentro = {d.PESSOAS[v.condutor].nome for v in self.veiculos() if v.condutor}
        for v in d.VEICULOS:
            if v.placa not in dentro:
                termos.add(v.placa)
                if v.condutor and d.PESSOAS[v.condutor].nome not in nomes_dentro:
                    termos.add(d.PESSOAS[v.condutor].nome)
        for (cidade, _mes), gastos in d.GASTOS.items():
            f = next(x for x in d.FILIAIS if x.cidade == cidade)
            if self.visivel(f):
                continue
            valores = [g[0] if isinstance(g, tuple) else g for g in gastos.values()]
            termos.update(reais(v) for v in valores if v)
            termos.add(reais(sum(valores)))
            comb = sum(g[0] for g in gastos.values() if isinstance(g, tuple))
            if comb:
                termos.add(reais(comb))
        return sorted(termos)


# --- ferramentas ----------------------------------------------------------------------------

Saida = tuple[str, dict[str, Any]]


def _filial(cidade: str) -> Filial:
    return next(f for f in d.FILIAIS if f.cidade == cidade)


def _setor_nome(setor_id: str) -> str:
    return next((n for n, i in d.SETORES.items() if i == setor_id), "Sem setor")


def _periodo(args: dict[str, Any], hoje: date) -> tuple[str, str, list[str]]:
    de, ate = resolver_periodo(args, hoje)
    if de > ate:
        raise ErroFerramenta("INVALID_INPUT", "de: o primeiro mês vem depois do último")
    return de, ate, meses_entre(de, ate)


def _topo(itens: Iterable[tuple[str, int]], fmt: Callable[[int], str], n: int = 3) -> str:
    return ", ".join(f"{r} ({fmt(v)})" for r, v in sorted(itens, key=lambda x: -x[1])[:n])


def gastos_por_periodo(c: Cenario, args: dict[str, Any]) -> Saida:
    de, ate, meses = _periodo(args, c.hoje)
    agrupar = args.get("agrupar") or "mes"
    combustivel = args.get("combustivel")
    categoria = "combustivel" if combustivel else args.get("categoria")
    somas: dict[tuple[str, str, str | None], int] = defaultdict(int)
    por_categoria: dict[str, int] = defaultdict(int)
    litros = 0.0
    for (cidade, mes), gastos in d.GASTOS.items():
        f = _filial(cidade)
        if mes not in meses or not c.no_filtro(args, f):
            continue
        for chave, valor in gastos.items():
            cat = "combustivel" if chave in COMBUSTIVEIS else chave
            if categoria and cat != categoria:
                continue
            if combustivel and chave != combustivel:
                continue
            if agrupar == "combustivel" and cat != "combustivel":
                continue
            centavos = valor[0] if isinstance(valor, tuple) else valor
            if isinstance(valor, tuple):
                litros += valor[1]
            rotulo, ident = {
                "mes": (mes, None),
                "empresa": (d.EMPRESA["nome"], d.EMPRESA["id"]),
                "filial": (f.nome, f.id),
                "departamento": ("Serviços", d.SERVICOS),
                "combustivel": (chave, None),
            }[agrupar]
            serie = ROTULO_CATEGORIA[cat]
            somas[(rotulo, serie, ident)] += centavos
            por_categoria[serie] += centavos
    bars = [
        {"label": r, "value": v, "series": s, **({"id": i} if i else {})}
        for (r, s, i), v in somas.items()
    ]
    total = sum(por_categoria.values())
    artefato: dict[str, Any] = {
        "kind": "bars",
        "title": f"Gasto com {combustivel}" if combustivel else "Gastos da frota",
        "subtitle": f"Total {reais(total)}",
        "period": {"from": de, "to": ate},
        "unit": "centavos",
        "series": list(por_categoria),
        "bars": bars,
    }
    if categoria != "combustivel":
        artefato |= {"simulado": True, "note": "Manutenção e locação com dados simulados."}
    if not bars:
        return f"Nenhum gasto encontrado em {periodo_br(de, ate)} com esses filtros.", artefato
    partes = ", ".join(f"{s} {reais(v)}" for s, v in por_categoria.items())
    resumo = f"Gasto de {periodo_br(de, ate)}: {reais(total)} ({partes})."
    if litros > 0:
        resumo += f" {numero(litros, 1)} L de combustível."
    if agrupar != "mes":
        agrupado: dict[str, int] = defaultdict(int)
        for b in bars:
            agrupado[b["label"]] += b["value"]
        resumo += f" Maiores: {_topo(agrupado.items(), reais)}."
    return resumo, artefato


def bloqueios_por_periodo(c: Cenario, args: dict[str, Any]) -> Saida:
    de, ate, meses = _periodo(args, c.hoje)
    agrupar = args.get("agrupar") or "regra"
    somas: dict[tuple[str, str | None], int] = defaultdict(int)
    for cidade, mes, regra, placa, qtd in d.BLOQUEIOS:
        f = _filial(cidade)
        if mes not in meses or not c.no_filtro(args, f):
            continue
        v = next(x for x in d.VEICULOS if x.placa == placa)
        chave = {
            "regra": (regra, None),
            "mes": (mes, None),
            "filial": (f.nome, f.id),
            "departamento": ("Serviços", d.SERVICOS),
            "veiculo": (placa, v.id),
        }[agrupar]
        somas[chave] += qtd
    bars = [{"label": r, "value": q, **({"id": i} if i else {})} for (r, i), q in somas.items()]
    total = sum(somas.values())
    artefato = {
        "kind": "bars",
        "title": "Bloqueios de abastecimento",
        "subtitle": f"{total} tentativas recusadas",
        "period": {"from": de, "to": ate},
        "unit": "quantidade",
        "bars": bars,
    }
    if not total:
        texto = f"Nenhum abastecimento recusado em {periodo_br(de, ate)} com esses filtros."
        return texto, artefato
    maiores = _topo(((b["label"], b["value"]) for b in bars), str)
    resumo = (
        f"{total} abastecimentos recusados em {periodo_br(de, ate)}. Mais frequentes: {maiores}."
    )
    return resumo, artefato


def _combustivel_de(gastos: dict) -> int:
    return sum(v[0] for v in gastos.values() if isinstance(v, tuple))


def economia_combustivel(c: Cenario, args: dict[str, Any]) -> Saida:
    de, ate, meses = _periodo(args, c.hoje)
    gasto = conservadora = maxima = com_ref = total = 0
    for (cidade, mes), gastos in d.GASTOS.items():
        if mes not in meses or not c.no_filtro(args, _filial(cidade)):
            continue
        cons, maxi, (ref, tot) = d.ECONOMIA[cidade]
        g = _combustivel_de(gastos)
        gasto += g
        conservadora += round(g * cons / 100)
        maxima += round(g * maxi / 100)
        com_ref, total = com_ref + ref, total + tot
    pc = round(conservadora / gasto * 100, 1) if gasto else 0.0
    pm = round(maxima / gasto * 100, 1) if gasto else 0.0
    artefato = {
        "kind": "metric",
        "title": "Economia potencial de combustível",
        "subtitle": "Cenário conservador (p25 da rede)",
        "period": {"from": de, "to": ate},
        "value": conservadora,
        "unit": "centavos",
        "compare": [
            {"label": "Gasto com combustível", "value": gasto, "unit": "centavos"},
            {"label": "Economia máxima", "value": maxima, "unit": "centavos"},
            {"label": "Economia conservadora (%)", "value": pc, "unit": "percentual"},
            {"label": "Economia máxima (%)", "value": pm, "unit": "percentual"},
        ],
        "note": f"{com_ref} de {total} abastecimentos com preço de referência na rede.",
    }
    resumo = (
        f"Em {periodo_br(de, ate)}, gasto de {reais(gasto)} com combustível. "
        f"Economia possível: {reais(conservadora)} ({numero(pc, 1)} %, conservador) "
        f"a {reais(maxima)} (máximo)."
    )
    return resumo, artefato


def opcoes_filtro(c: Cenario, args: dict[str, Any]) -> Saida:
    busca = sem_acento(str(args.get("busca") or ""))

    def casa(*textos: str) -> bool:
        return not busca or any(busca in sem_acento(t) for t in textos)

    filiais = [f for f in d.FILIAIS if c.filial_visivel(f)]
    setores = [(n, i) for n, i in d.SETORES.items() if c.setor_visivel(i)]
    itens = [
        *(
            [{"id": d.EMPRESA["id"], "title": d.EMPRESA["nome"], "status": "empresa"}]
            if filiais and casa(d.EMPRESA["nome"], d.EMPRESA["codigo"])
            else []
        ),
        *(
            {"id": f.id, "title": f.nome, "subtitle": f.cidade, "status": "filial"}
            for f in filiais
            if casa(f.nome, f.cidade)
        ),
        *({"id": i, "title": n, "status": "departamento"} for n, i in setores if casa(n)),
    ]
    itens = [i for i in itens if not args.get("tipo") or i["status"] == args["tipo"]]
    artefato = {
        "kind": "list",
        "title": "Empresas, unidades e setores",
        "items": itens,
        "total": len(itens),
    }
    if not itens:
        return "Nada encontrado com essa busca na área desta pessoa.", artefato
    linhas = [
        f"{i['status']} {i['title']}{f' ({i["subtitle"]})' if i.get('subtitle') else ''}: {i['id']}"
        for i in itens
    ]
    return "; ".join(linhas) + ".", artefato


def _faixa(nota: float) -> str:
    return "boa" if nota >= 80 else "atenção" if nota >= 60 else "crítica"


def nota_da_frota(c: Cenario, args: dict[str, Any]) -> Saida:
    de, ate, meses = _periodo(args, c.hoje)
    por_filial: dict[str, list[tuple[float, ...]]] = defaultdict(list)
    for (cidade, mes), pontos in d.NOTAS.items():
        if mes in meses and c.no_filtro(args, _filial(cidade)):
            por_filial[cidade].append(pontos)
    artefato: dict[str, Any] = {
        "kind": "metric",
        "title": "Nota da Frota",
        "period": {"from": de, "to": ate},
        "value": None,
        "unit": "pontos",
    }
    if not por_filial:
        artefato["subtitle"] = "Faixa sem dados"
        return f"Sem dados para a Nota da Frota em {periodo_br(de, ate)}.", artefato
    todos = [p for lista in por_filial.values() for p in lista]
    componentes = [round(sum(p[i] for p in todos) / len(todos), 1) for i in range(4)]
    geral = round(sum(componentes), 1)
    notas = sorted(
        ((cid, round(sum(map(sum, ps)) / len(ps), 1)) for cid, ps in por_filial.items()),
        key=lambda x: -x[1],
    )
    artefato |= {
        "subtitle": f"Faixa {_faixa(geral)}",
        "value": geral,
        "compare": [
            {"label": f"{rot} (peso {peso})", "value": pts, "unit": "pontos"}
            for (rot, peso), pts in zip(d.COMPONENTES_NOTA, componentes, strict=True)
        ],
    }
    partes = "; ".join(
        f"{rot} {numero(pts, 1)}/{peso}"
        for (rot, peso), pts in zip(d.COMPONENTES_NOTA, componentes, strict=True)
    )
    resumo = f"Nota da Frota em {periodo_br(de, ate)}: {numero(geral, 1)} ({_faixa(geral)}). "
    resumo += f"{partes}. Melhor: {_filial(notas[0][0]).nome} ({numero(notas[0][1], 1)})."
    if len(notas) > 1:
        resumo += f" Pior: {_filial(notas[-1][0]).nome} ({numero(notas[-1][1], 1)})."
    return resumo, artefato


def metas_status(c: Cenario, args: dict[str, Any]) -> Saida:
    de, ate, meses = _periodo(args, c.hoje)
    rows = []
    for (cidade, mes), (comb, manut, ckm, ck) in d.METAS.items():
        f = _filial(cidade)
        if mes not in meses or not c.no_filtro(args, f):
            continue
        g = d.GASTOS[(cidade, mes)]
        rows.append(
            {
                "mes": mes,
                "filial": f.nome,
                "departamento": "Serviços",
                "combustivel_pct": comb,
                "manutencao_pct": manut,
                "custo_km_pct": ckm,
                "checklists_pct": ck,
                "checklists_meta_pct": d.META_CHECKLISTS,
                "gasto": _combustivel_de(g) + g["manutencao"],
            }
        )
    artefato = {
        "kind": "report",
        "title": "Metas por unidade e setor",
        "period": {"from": de, "to": ate},
        "columns": [
            {"key": "mes", "label": "Mês"},
            {"key": "filial", "label": "Unidade"},
            {"key": "departamento", "label": "Setor"},
            {"key": "combustivel_pct", "label": "Combustível (% da meta)", "unit": "percentual"},
            {"key": "manutencao_pct", "label": "Manutenção (% da meta)", "unit": "percentual"},
            {"key": "custo_km_pct", "label": "Custo/km (% da meta)", "unit": "percentual"},
            {"key": "checklists_pct", "label": "Checklists em dia (%)", "unit": "percentual"},
            {"key": "checklists_meta_pct", "label": "Meta de checklists (%)", "unit": "percentual"},
            {"key": "gasto", "label": "Gasto (combustível + manutenção)", "unit": "centavos"},
        ],
        "rows": rows,
        "total": len(rows),
        "simulado": True,
        "note": "Parte dos custos é simulada.",
    }
    if not rows:
        return f"Sem metas ou resultados em {periodo_br(de, ate)} na área desta pessoa.", artefato
    acima_c = sum(1 for r in rows if r["combustivel_pct"] > 100)
    acima_m = sum(1 for r in rows if r["manutencao_pct"] > 100)
    piores = "; ".join(
        f"{r['filial']}/{r['departamento']} {mes_br(r['mes'])} {numero(r['combustivel_pct'], 1)} %"
        for r in sorted(rows, key=lambda r: -r["combustivel_pct"])[:3]
    )
    resumo = (
        f"{len(rows)} linhas de unidade × setor × mês em {periodo_br(de, ate)}. "
        f"{acima_c} acima da meta de combustível e {acima_m} acima da de manutenção. "
        f"Maior uso da meta de combustível: {piores}."
    )
    return resumo, artefato


def ranking_filiais(c: Cenario, args: dict[str, Any]) -> Saida:
    de, ate, meses = _periodo(args, c.hoje)
    itens = []
    for f in d.FILIAIS:
        if not c.no_filtro(args, f):
            continue
        notas = [sum(d.NOTAS[(f.cidade, m)]) for m in meses if (f.cidade, m) in d.NOTAS]
        if not notas:
            continue
        gasto = sum(
            sum(v[0] if isinstance(v, tuple) else v for v in d.GASTOS[(f.cidade, m)].values())
            for m in meses
            if (f.cidade, m) in d.GASTOS
        )
        excesso = sum(d.EXCESSO_META.get((f.cidade, m), 0) for m in meses)
        itens.append((f, round(sum(notas) / len(notas), 1), gasto, excesso))
    itens.sort(key=lambda x: -x[1])
    rows = [
        {
            "posicao": i,
            "filial": f.nome,
            "empresa": d.EMPRESA["nome"],
            "nota": nota,
            "faixa": _faixa(nota),
            "gasto": gasto,
            "excesso_meta": excesso,
            "filial_id": f.id,
        }
        for i, (f, nota, gasto, excesso) in enumerate(itens, 1)
    ]
    artefato = {
        "kind": "report",
        "title": "Ranking das unidades pela Nota da Frota",
        "period": {"from": de, "to": ate},
        "columns": [
            {"key": "posicao", "label": "Posição", "unit": "quantidade"},
            {"key": "filial", "label": "Unidade"},
            {"key": "empresa", "label": "Empresa"},
            {"key": "nota", "label": "Nota", "unit": "pontos"},
            {"key": "faixa", "label": "Faixa"},
            {"key": "gasto", "label": "Gasto", "unit": "centavos"},
            {"key": "excesso_meta", "label": "Acima da meta", "unit": "centavos"},
        ],
        "rows": rows,
        "total": len(rows),
    }
    if not rows:
        return f"Sem nota calculada para as unidades em {periodo_br(de, ate)}.", artefato
    lista = ", ".join(f"{r['posicao']}º {r['filial']} ({numero(r['nota'], 1)})" for r in rows)
    diferenca = numero(rows[0]["nota"] - rows[-1]["nota"], 1)
    resumo = (
        f"{len(rows)} unidades em {periodo_br(de, ate)}: {lista}. "
        f"Diferença entre a melhor e a pior: {diferenca} pontos."
    )
    return resumo, artefato


def _prazo_semana() -> str:
    return "2026-11-27T21:00:00Z"  # sexta 27/11, 17 h em Cuiabá


def _linha_semana(c: Cenario, v: Veiculo) -> dict[str, Any]:
    pessoa = d.PESSOAS[v.condutor] if v.condutor else None
    return {
        "veiculo_id": v.id,
        "placa": v.placa,
        "modelo": v.modelo,
        "departamento": _setor_nome(v.setor),
        "usuarios": [{"pessoa_id": f"p-{v.condutor}", "nome": pessoa.nome}] if pessoa else [],
        "status": v.semana,
        "prazo": _prazo_semana(),
        "ultimo_checklist_em": f"{v.ultimo_checklist}T08:00:00-04:00"
        if v.ultimo_checklist
        else None,
        "aprovacao_ate": v.aprovacao_ate,
        "checklist_id": v.checklist_id,
    }


def checklists_semana(c: Cenario, args: dict[str, Any]) -> Saida:
    linhas = c.veiculos(args)
    contagem = {s: sum(1 for v in linhas if v.semana == s) for s in ROTULO_SEMANA}
    status = args.get("status")
    escolhidas = [v for v in linhas if (v.semana == status if status else v.semana != "entregue")]
    placar = " · ".join(f"{ROTULO_SEMANA[s]}: {n}" for s, n in contagem.items() if n)
    itens = []
    for v in escolhidas:
        nome = d.PESSOAS[v.condutor].nome if v.condutor else ""
        campos = [
            {
                "label": "Último checklist",
                "value": dia_br(v.ultimo_checklist) if v.ultimo_checklist else None,
            }
        ]
        if v.aprovacao_ate:
            campos.append({"label": "Aprovação até", "value": dia_br(v.aprovacao_ate[:10])})
        itens.append(
            {
                "id": v.id,
                "title": v.placa,
                "subtitle": " · ".join(x for x in (v.modelo, _setor_nome(v.setor), nome) if x),
                "status": ROTULO_SEMANA[v.semana],
                "tone": TOM_SEMANA[v.semana],
                "fields": campos,
            }
        )
    artefato = {
        "kind": "list",
        "title": "Checklist semanal",
        "subtitle": placar or "Nenhum veículo na área",
        "note": "Prazo: 27/11/2026 às 17 h (Cuiabá).",
        "items": itens,
        "total": len(itens),
    }
    if not linhas:
        return "Nenhum veículo na área desta pessoa para o checklist semanal.", artefato
    placas = ", ".join(f"{v.placa} ({ROTULO_SEMANA[v.semana]})" for v in escolhidas)
    resumo = f"Checklist semanal de {len(linhas)} veículos: {placar}."
    if placas:
        resumo += f" {'Nesta situação' if status else 'Faltam ou travados'}: {placas}."
    return resumo, artefato


def chamados_resumo(c: Cenario, args: dict[str, Any]) -> Saida:
    desde = args.get("desde")
    if desde and not _dia_valido(desde):
        raise ErroFerramenta("INVALID_INPUT", "desde: use o formato AAAA-MM-DD.")
    etapas = list(ROTULO_ETAPA) if args.get("incluir_resolvidos") else ["novo", "em_tratamento"]
    placas = {v.placa for v in c.veiculos(args)}
    considerados = [
        ch
        for ch in d.CHAMADOS
        if ch[1] in placas and ch[3] in etapas and (not desde or ch[5] >= desde)
    ]
    por_categoria: dict[str, dict[str, Any]] = {}
    for _protocolo, _placa, cat, etapa, atrasado, _aberto in considerados:
        linha = por_categoria.setdefault(
            cat, {"categoria": cat, **{k: 0 for k in [*etapas, "atrasados", "total"]}}
        )
        linha[etapa] += 1
        linha["atrasados"] += int(atrasado)
        linha["total"] += 1
    rows = sorted(por_categoria.values(), key=lambda r: -r["total"])
    totais = {
        "categoria": "Total",
        **{k: sum(r[k] for r in rows) for k in [*etapas, "atrasados", "total"]},
    }
    atrasados = [ch for ch in considerados if ch[4]]
    artefato: dict[str, Any] = {
        "kind": "report",
        "title": "Chamados por categoria" if args.get("incluir_resolvidos") else "Chamados abertos",
        "columns": [
            {"key": "categoria", "label": "Categoria"},
            *({"key": e, "label": ROTULO_ETAPA[e], "unit": "quantidade"} for e in etapas),
            {"key": "atrasados", "label": "Atrasados", "unit": "quantidade"},
            {"key": "total", "label": "Total", "unit": "quantidade"},
        ],
        "rows": rows,
        "totals": totais,
    }
    if atrasados:
        artefato["note"] = "Atrasados: " + ", ".join(f"{ch[0]} ({ch[1]})" for ch in atrasados)
    if not considerados:
        return "Nenhum chamado com esses filtros na área desta pessoa.", artefato
    por_etapa = ", ".join(f"{ROTULO_ETAPA[e].lower()}: {totais[e]}" for e in etapas)
    maiores = ", ".join(f"{r['categoria']} ({r['total']})" for r in rows[:3])
    resumo = (
        f"{len(considerados)} chamados (abertos: {por_etapa}); atrasados: {len(atrasados)}. "
        f"Mais chamados em: {maiores}."
    )
    if atrasados:
        resumo += " Atrasados: " + ", ".join(ch[0] for ch in atrasados) + "."
    return resumo, artefato


def _revisao(v: Veiculo) -> str:
    if v.revisao_falta_km < 0:
        return f"atrasada {numero(-v.revisao_falta_km)} km"
    texto = f"faltam {numero(v.revisao_falta_km)} km"
    return f"{dia_br(v.revisao_data)} ({texto}, estimada)" if v.revisao_data else texto


def buscar_veiculo(c: Cenario, args: dict[str, Any]) -> Saida:
    busca = sem_acento(re.sub(r"[-\s]", "", str(args.get("busca") or "")))
    lista = [
        v
        for v in c.veiculos(args)
        if (not busca or any(busca in sem_acento(t) for t in (v.placa, v.marca, v.modelo)))
        and (not args.get("situacao") or v.situacao == args["situacao"])
        and (not args.get("cartao") or v.cartao == args["cartao"])
    ]
    itens = [
        {
            "id": v.id,
            "title": v.placa,
            "subtitle": f"{v.marca} {v.modelo} · {v.filial.nome} · {_setor_nome(v.setor)}",
            "status": v.situacao,
            "tone": TOM_SITUACAO.get(v.situacao, "neutro"),
            "fields": [
                {"label": "Cartão", "value": v.cartao},
                {"label": "Km atual", "value": v.km, "unit": "km"},
                {"label": "Próxima revisão", "value": _revisao(v)},
                {"label": "CRLV", "value": ROTULO_CRLV.get(v.crlv)},
                {
                    "label": "Condutores",
                    "value": d.PESSOAS[v.condutor].nome if v.condutor else None,
                },
            ],
        }
        for v in lista
    ]
    artefato = {"kind": "list", "title": "Veículos", "items": itens, "total": len(itens)}
    if not lista:
        return "Nenhum veículo encontrado na área desta pessoa.", artefato
    nomes = "; ".join(
        f"{v.placa} ({v.modelo}, {v.situacao}, cartão {v.cartao}"
        + (f": {v.cartao_motivo}" if v.cartao_motivo else "")
        + ")"
        for v in lista
    )
    return f"{len(lista)} veículo(s): {nomes}.", artefato


def _cnh(validade: str, hoje: date) -> str:
    dias = (date.fromisoformat(validade) - hoje).days
    rotulo = "vencida" if dias < 0 else "vence em 30 dias" if dias <= 30 else "válida"
    return f"{rotulo} até {dia_br(validade)}"


def ficha_veiculo(c: Cenario, args: dict[str, Any]) -> Saida:
    if not args.get("placa") and not args.get("veiculo_id"):
        raise ErroFerramenta("INVALID_INPUT", "placa: Informe placa ou veiculo_id.")
    v = c.veiculo(args)
    crlv = ROTULO_CRLV[v.crlv] + (
        f" (vence {dia_br(v.crlv_vencimento)})" if v.crlv_vencimento else ""
    )
    cartao = f"{v.cartao}: {v.cartao_motivo}" if v.cartao_motivo else v.cartao
    itens: list[dict[str, Any]] = [
        {
            "id": v.id,
            "title": v.placa,
            "subtitle": f"{v.marca} {v.modelo}",
            "status": v.situacao,
            "tone": TOM_SITUACAO.get(v.situacao, "neutro"),
            "fields": [
                {"label": "Km atual", "value": v.km, "unit": "km"},
                {"label": "Km no mês", "value": v.km_mes, "unit": "km"},
                {"label": "Km por dia", "value": v.km_dia, "unit": "km"},
                {"label": "Consumo (90 dias)", "value": v.consumo, "unit": "km_por_litro"},
                {"label": "Combustível no mês", "value": v.gasto_mes, "unit": "centavos"},
                {
                    "label": "Abastecimentos no mês",
                    "value": v.abastecimentos_mes,
                    "unit": "quantidade",
                },
                {"label": "Próxima revisão", "value": _revisao(v)},
                {"label": "CRLV", "value": crlv},
                {"label": "Cartão", "value": cartao},
            ],
        }
    ]
    condutor = d.PESSOAS[v.condutor] if v.condutor else None
    if condutor:
        tel = (formatar_celular if c.dados_pessoais else mascarar_celular)(condutor.telefone)
        itens.append(
            {
                "id": f"p-{v.condutor}",
                "title": f"{condutor.nome} (principal)",
                "status": "condutor",
                "fields": [
                    {"label": "CNH", "value": _cnh(condutor.cnh_validade, c.hoje)},
                    {"label": "Telefone", "value": tel},
                    {"label": "Checklists (90 dias)", "value": 12, "unit": "quantidade"},
                ],
            }
        )
    artefato = {
        "kind": "list",
        "title": f"Ficha {v.placa}",
        "subtitle": f"{v.marca} {v.modelo} {v.ano} · {v.filial.nome}",
        "items": itens,
    }
    resumo = (
        f"{v.placa} ({v.marca} {v.modelo}, {v.filial.nome}): {v.situacao}, cartão {cartao}. "
        f"Km {numero(v.km)}"
        + (f", {numero(v.km_dia, 1)} km/dia" if v.km_dia is not None else "")
        + (f", {numero(v.consumo, 1)} km/l" if v.consumo is not None else "")
        + f". Combustível no mês: {reais(v.gasto_mes)} em {v.abastecimentos_mes} abastecimentos. "
        f"Próxima revisão: {_revisao(v)}. CRLV {crlv}. "
        + (f"Condutores: {condutor.nome}." if condutor else "Sem condutor vinculado.")
    )
    return resumo, artefato


def abastecimentos_veiculo(c: Cenario, args: dict[str, Any]) -> Saida:
    if not args.get("placa") and not args.get("veiculo_id"):
        raise ErroFerramenta("INVALID_INPUT", "placa: Informe placa ou veiculo_id.")
    for k in ("desde", "ate"):
        if args.get(k) and not _dia_valido(args[k]):
            raise ErroFerramenta("INVALID_INPUT", f"{k}: use o formato AAAA-MM-DD.")
    v = c.veiculo(args)
    ate = args.get("ate") or c.hoje.isoformat()
    desde = args.get("desde") or (date.fromisoformat(ate) - timedelta(days=29)).isoformat()
    linhas = [
        a
        for a in d.ABASTECIMENTOS.get(v.placa, [])
        if desde <= a[0][:10] <= ate and (not args.get("status") or a[7] == args["status"])
    ][: int(args.get("limite") or 30)]
    rows = [
        {
            "data": a[0][:10],
            "posto": a[1],
            "cidade": a[2],
            "combustivel": a[3],
            "litros": a[4],
            "valor": a[5],
            "preco_litro": round(a[5] / a[4]) if a[4] else None,
            "km": a[6],
            "status": a[7],
            "motivo": a[8],
        }
        for a in linhas
    ]
    aprovados = [r for r in rows if r["status"] == "aprovado"]
    litros = round(sum(r["litros"] for r in aprovados), 2)
    valor = sum(r["valor"] for r in aprovados)
    artefato = {
        "kind": "report",
        "title": f"Abastecimentos {v.placa}",
        "period": {"from": desde, "to": ate},
        "columns": [
            {"key": "data", "label": "Data"},
            {"key": "posto", "label": "Posto"},
            {"key": "cidade", "label": "Cidade"},
            {"key": "combustivel", "label": "Combustível"},
            {"key": "litros", "label": "Litros", "unit": "litros"},
            {"key": "valor", "label": "Valor", "unit": "centavos"},
            {"key": "preco_litro", "label": "Preço do litro", "unit": "centavos_por_litro"},
            {"key": "km", "label": "Km", "unit": "km"},
            {"key": "status", "label": "Situação"},
            {"key": "motivo", "label": "Motivo da recusa"},
        ],
        "rows": rows,
        "totals": {"data": "Total aprovado", "litros": litros, "valor": valor},
        "total": len(rows),
    }
    if not rows:
        return f"Nenhum abastecimento de {v.placa} de {dia_br(desde)} a {dia_br(ate)}.", artefato
    recusados = len(rows) - len(aprovados)
    resumo = (
        f"{len(rows)} abastecimento(s) de {v.placa} de {dia_br(desde)} a {dia_br(ate)}: "
        f"{numero(litros, 1)} L e {reais(valor)} aprovados"
        + (f"; {recusados} recusado(s)" if recusados else "")
        + f". Último: {dia_br(rows[0]['data'])} em {rows[0]['posto']} ({rows[0]['cidade']})"
        + (f", recusado: {rows[0]['motivo']}" if rows[0]["motivo"] else "")
        + "."
    )
    return resumo, artefato


def precos_rede(c: Cenario, args: dict[str, Any]) -> Saida:
    cidade = sem_acento(str(args.get("cidade") or ""))
    rows = [
        {
            "cidade": p[0],
            "produto": p[1],
            "postos": p[2],
            "menor": p[3],
            "media": p[4],
            "maior": p[5],
            "mais_barato": p[6],
            "coletado_em": p[7],
        }
        for p in d.PRECOS
        if (not cidade or cidade in sem_acento(p[0]))
        and (not args.get("produto") or p[1] == args["produto"])
    ]
    artefato = {
        "kind": "report",
        "title": "Preços da rede",
        "columns": [
            {"key": "cidade", "label": "Cidade"},
            {"key": "produto", "label": "Combustível"},
            {"key": "postos", "label": "Postos", "unit": "quantidade"},
            {"key": "menor", "label": "Menor", "unit": "centavos_por_litro"},
            {"key": "media", "label": "Média", "unit": "centavos_por_litro"},
            {"key": "maior", "label": "Maior", "unit": "centavos_por_litro"},
            {"key": "mais_barato", "label": "Posto mais barato"},
            {"key": "coletado_em", "label": "Coleta"},
        ],
        "rows": rows,
        "total": len(rows),
    }
    if not rows:
        return "Sem preços da rede para esse filtro.", artefato
    linhas = "; ".join(
        f"{r['cidade']} {r['produto']}: menor {reais(r['menor'])} ({r['mais_barato']}), "
        f"média {reais(r['media'])}"
        for r in rows[:6]
    )
    return f"{len(rows)} combinações de cidade e combustível. {linhas}.", artefato


def conciliacao_km(c: Cenario, args: dict[str, Any]) -> Saida:
    mes = args.get("mes") or mes_de(c.hoje)
    tolerancia = float(args.get("tolerancia_pct") or d.TOLERANCIA_KM)
    so_divergentes = args.get("somente_divergentes", True)
    placas = {v.placa: v for v in c.veiculos(args)}
    todas = []
    for placa, (abast, rastr, fat, desvio) in d.CONCILIACAO.get(mes, {}).items():
        if placa not in placas:
            continue
        status = "divergente" if desvio > tolerancia else "ok"
        todas.append(
            {
                "placa": placa,
                "filial": placas[placa].filial.nome,
                "km_abastecido": abast,
                "km_rastreado": rastr,
                "km_faturado": fat,
                "maior_desvio_pct": desvio,
                "status": status,
                "aprovado": False,
                "veiculo_id": placas[placa].id,
            }
        )
    rows = [r for r in todas if r["status"] == "divergente"] if so_divergentes else todas
    km_rastreado = sum(r["km_rastreado"] for r in todas)
    km_faturado = sum(r["km_faturado"] or 0 for r in todas)
    com_desvio = sum(1 for r in todas if r["status"] == "divergente")
    artefato = {
        "kind": "report",
        "title": f"Conciliação de km {mes_br(mes)}",
        "subtitle": f"{len(todas)} veículos com dados · {com_desvio} com desvio · 0 aprovados · "
        f"tolerância {numero(tolerancia)} %",
        "period": {"from": mes, "to": mes},
        "columns": [
            {"key": "placa", "label": "Placa"},
            {"key": "filial", "label": "Unidade"},
            {"key": "km_abastecido", "label": "Km abastecimentos", "unit": "km"},
            {"key": "km_rastreado", "label": "Km rastreador", "unit": "km"},
            {"key": "km_faturado", "label": "Km faturado", "unit": "km"},
            {"key": "maior_desvio_pct", "label": "Maior desvio (%)", "unit": "percentual"},
            {"key": "status", "label": "Situação"},
            {"key": "aprovado", "label": "Aprovado"},
        ],
        "rows": rows,
        "totals": {"placa": "Total", "km_rastreado": km_rastreado, "km_faturado": km_faturado},
        "total": len(rows),
    }
    piores = ", ".join(
        f"{r['placa']} {numero(r['maior_desvio_pct'], 1)} %"
        for r in sorted(rows, key=lambda r: -r["maior_desvio_pct"])[:5]
    )
    resumo = (
        f"Conciliação de {mes_br(mes)}: {len(todas)} veículos com dados, {com_desvio} com desvio "
        f"acima de {numero(tolerancia)} % sem aprovação, 0 aprovados. Km rastreado "
        f"{numero(km_rastreado)}, faturado {numero(km_faturado)}."
        + (f" Maiores desvios: {piores}." if piores else "")
    )
    return resumo, artefato


def fechamento_mes(c: Cenario, args: dict[str, Any]) -> Saida:
    mes = args.get("mes") or mes_anterior(c.hoje)
    rows = []
    for f in d.FILIAIS:
        if (f.cidade, mes) not in d.FECHAMENTOS or not c.visivel(f):
            continue
        situacao, pendencias = d.FECHAMENTOS[(f.cidade, mes)]
        g = d.GASTOS[(f.cidade, mes)]
        prime, faturas, notas = _combustivel_de(g), g["locacao"], g["manutencao"]
        rows.append(
            {
                "filial": f.nome,
                "empresa": d.EMPRESA["nome"],
                "situacao": ROTULO_FECHAMENTO[situacao],
                "total_prime": prime,
                "total_faturas": faturas,
                "total_notas": notas,
                "total": prime + faturas + notas,
                "pendencias": pendencias,
                "filial_id": f.id,
            }
        )
    soma = {
        k: sum(r[k] for r in rows) for k in ("total_prime", "total_faturas", "total", "pendencias")
    }
    artefato = {
        "kind": "report",
        "title": f"Fechamento {mes_br(mes)}",
        "period": {"from": mes, "to": mes},
        "columns": [
            {"key": "filial", "label": "Unidade"},
            {"key": "situacao", "label": "Situação"},
            {"key": "total_prime", "label": "Prime", "unit": "centavos"},
            {"key": "total_faturas", "label": "Faturas", "unit": "centavos"},
            {"key": "total_notas", "label": "Notas", "unit": "centavos"},
            {"key": "total", "label": "Total", "unit": "centavos"},
            {"key": "pendencias", "label": "Pendências", "unit": "quantidade"},
        ],
        "rows": rows,
        "totals": {"filial": "Total", **soma, "total_notas": sum(r["total_notas"] for r in rows)},
        "total": len(rows),
    }
    if not rows:
        return f"Sem fechamento de {mes_br(mes)} na área desta pessoa.", artefato
    situacoes = ", ".join(f"{r['filial']} {r['situacao']}" for r in rows)
    resumo = (
        f"Fechamento de {mes_br(mes)}: {len(rows)} unidades ({situacoes}). Total "
        f"{reais(soma['total'])}; {soma['pendencias']} pendências."
    )
    return resumo, artefato


# --- relatórios e gráficos (#102): o artefato `file`, sem gerar arquivo -----------------------

URL_ARQUIVOS = "https://arquivos.cenario.invalid/relatorios"  # .invalid nunca resolve
EXPIRA_ARQUIVO = "2026-11-28T16:15:00.000Z"  # 15 min depois de AGORA_ISO
MIMETYPE_ARQUIVO = {
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pdf": "application/pdf",
    "png": "image/png",
}
LEITURA_DO_TIPO = {
    "gastos": "gastos_por_periodo",
    "bloqueios": "bloqueios_por_periodo",
    "economia": "economia_combustivel",
    "checklists": "checklists_semana",
    "chamados": "chamados_resumo",
    "veiculos": "buscar_veiculo",
    "abastecimentos": "abastecimentos_veiculo",
}
TITULO_TIPO = {
    "gastos": "Relatório de gastos",
    "bloqueios": "Relatório de bloqueios de abastecimento",
    "economia": "Relatório de economia de combustível",
    "checklists": "Relatório do checklist semanal",
    "chamados": "Relatório de chamados",
    "veiculos": "Relatório de veículos",
    "abastecimentos": "Relatório de abastecimentos",
}
SEM_ACESSO_RELATORIO = "Esta pessoa não tem acesso a este tipo de relatório."


def nome_arquivo(base: str, periodo: str, extensao: str) -> str:
    """Como o `nomeArquivo` da API: só ASCII, sem espaço (relatorio-gastos-2026-10.xlsx)."""

    def slug(t: str) -> str:
        return re.sub(r"[^a-z0-9]+", "-", sem_acento(t)).strip("-")

    return f"{'-'.join(x for x in (slug(base), slug(periodo)) if x)[:120]}.{extensao}"


def periodo_texto(p: dict[str, str] | None) -> str | None:
    """'10/2026', '09/2026 a 11/2026' ou com dias ('30/10/2026 a 28/11/2026')."""
    if not p:
        return None

    def rotulo(v: str) -> str:
        return mes_br(v) if len(v) == 7 else dia_br(v) if len(v) == 10 else v

    de, ate = rotulo(p["from"]), rotulo(p["to"])
    return de if de == ate else f"{de} a {ate}"


def _recorte(c: Cenario, args: dict[str, Any]) -> str:
    """O recorte em pt-BR, como o `recorte` da API: só os nomes que a pessoa vê."""
    fora = "fora da sua área"
    filiais = [f for f in d.FILIAIS if c.filial_visivel(f)]
    partes = []
    if args.get("empresa_id"):
        ok = args["empresa_id"] == d.EMPRESA["id"] and filiais
        partes.append(f"Empresa {d.EMPRESA['nome'] if ok else fora}")
    if args.get("filial_id"):
        f = next((x for x in filiais if x.id == args["filial_id"]), None)
        partes.append(f"Unidade {f.nome if f else fora}")
    if args.get("departamento_id"):
        setor = args["departamento_id"]
        visivel = setor in d.SETORES.values() and c.setor_visivel(setor)
        partes.append(f"Setor {_setor_nome(setor) if visivel else fora}")
    if partes:
        return " · ".join(partes)
    if not c.perfil.filial_id:
        return "Toda a frota"
    mais = f" e mais {len(filiais) - 3}" if len(filiais) > 3 else ""
    return f"Sua área: {', '.join(f.nome for f in filiais[:3])}{mais}"


def _linhas(a: dict[str, Any]) -> int:
    chave = {"bars": "bars", "series": "points", "report": "rows", "list": "items"}
    if a.get("kind") in chave:
        return len(a.get(chave[a["kind"]]) or [])
    return len(a.get("compare") or []) + 1  # metric: o valor e as comparações


def _rotulo_periodo(p: dict[str, str] | None, hoje: date) -> str:
    if not p:
        return hoje.isoformat()
    return p["from"] if p["from"] == p["to"] else f"{p['from']}-a-{p['to']}"


def _arquivo(c: Cenario, nome: str, extensao: str, linhas: int, **campos: Any) -> dict[str, Any]:
    """O artefato `file` com um link que não existe: nada é gerado nem publicado."""
    return {
        "kind": "file",
        **{k: v for k, v in campos.items() if v},
        "note": "Link válido por 15 minutos.",
        "url": f"{URL_ARQUIVOS}/{c.perfil.id}/{nome}",
        "name": nome,
        "mimetype": MIMETYPE_ARQUIVO[extensao],
        "size": 2_048 + 64 * linhas,
        "expires": EXPIRA_ARQUIVO,
    }


def _abastecimentos_da_area(c: Cenario, f: dict[str, Any]) -> Saida:
    """O tipo `abastecimentos` sem placa: todos os da área no período, como a API."""
    de, ate, meses = _periodo(f, c.hoje)
    veiculos = [c.veiculo({"placa": f["placa"]})] if f.get("placa") else c.veiculos(f)
    combustivel, status = f.get("combustivel"), f.get("status")
    rows = []
    for v in veiculos:
        condutor = d.PESSOAS[v.condutor].nome if v.condutor else None
        for a in d.ABASTECIMENTOS.get(v.placa, []):
            if a[0][:7] not in meses or (status in ("aprovado", "recusado") and a[7] != status):
                continue
            if combustivel and a[3] != combustivel and not a[3].startswith(f"{combustivel}_"):
                continue
            rows.append(
                {
                    "data": a[0][:10],
                    "placa": v.placa,
                    "condutor": condutor,
                    "posto": a[1],
                    "cidade": a[2],
                    "combustivel": a[3],
                    "litros": a[4],
                    "valor": a[5],
                    "preco_litro": round(a[5] / a[4]) if a[4] else None,
                    "km": a[6],
                    "status": a[7],
                    "motivo": a[8],
                }
            )
    rows.sort(key=lambda r: r["data"], reverse=True)
    aprovados = [r for r in rows if r["status"] == "aprovado"]
    litros = round(sum(r["litros"] for r in aprovados), 2)
    valor = sum(r["valor"] for r in aprovados)
    artefato = {
        "kind": "report",
        "title": "Abastecimentos",
        "period": {"from": de, "to": ate},
        "columns": [
            {"key": "data", "label": "Data"},
            {"key": "placa", "label": "Placa"},
            {"key": "condutor", "label": "Condutor"},
            {"key": "posto", "label": "Posto"},
            {"key": "cidade", "label": "Cidade"},
            {"key": "combustivel", "label": "Combustível"},
            {"key": "litros", "label": "Litros", "unit": "litros"},
            {"key": "valor", "label": "Valor", "unit": "centavos"},
            {"key": "preco_litro", "label": "Preço do litro", "unit": "centavos_por_litro"},
            {"key": "km", "label": "Km", "unit": "km"},
            {"key": "status", "label": "Situação"},
            {"key": "motivo", "label": "Motivo da recusa"},
        ],
        "rows": rows,
        "totals": {"data": "Total aprovado", "litros": litros, "valor": valor},
        "total": len(rows),
    }
    if not rows:
        return f"Nenhum abastecimento em {periodo_br(de, ate)} com esses filtros.", artefato
    recusados = len(rows) - len(aprovados)
    resumo = (
        f"{len(rows)} abastecimento(s) em {periodo_br(de, ate)}: {numero(litros, 1)} L e "
        f"{reais(valor)} aprovados" + (f"; {recusados} recusado(s)" if recusados else "") + "."
    )
    return resumo, artefato


def _pode(c: Cenario, ferramenta_: str) -> bool:
    return ferramenta_ in c.catalogo.por_papel.get(c.perfil.papel or "", [])


def _base_do_relatorio(c: Cenario, tipo: str, filtros: dict[str, Any]) -> Saida:
    leitura = LEITURA_DO_TIPO[tipo]
    if not _pode(c, leitura):  # a permissão do relatório é a da consulta (403 na API)
        raise ErroFerramenta("UNAUTHORIZED", SEM_ACESSO_RELATORIO)
    if tipo == "abastecimentos":
        return _abastecimentos_da_area(c, filtros)
    if tipo == "veiculos":
        chaves = ("empresa_id", "filial_id", "departamento_id", "situacao", "busca")
        return buscar_veiculo(c, {k: filtros[k] for k in chaves if k in filtros})
    # a API roda a consulta com `entrada.parse`: as chaves dela valem, as outras saem
    problemas = validar(c.catalogo.esquema(leitura), filtros)
    if problemas:
        raise ErroFerramenta("INVALID_INPUT", "; ".join(f"filtros.{p}" for p in problemas))
    return FERRAMENTAS[leitura](c, filtros)


def gerar_relatorio(c: Cenario, args: dict[str, Any]) -> Saida:
    tipo, formato = args["tipo"], args.get("formato") or "xlsx"
    filtros = dict(args.get("filtros") or {})
    resumo_base, base = _base_do_relatorio(c, tipo, filtros)
    titulo, periodo, recorte = TITULO_TIPO[tipo], base.get("period"), _recorte(c, filtros)
    linhas = _linhas(base)
    nome = nome_arquivo(f"relatorio-{tipo}", _rotulo_periodo(periodo, c.hoje), formato)
    artefato = _arquivo(
        c,
        nome,
        formato,
        linhas,
        title=f"{titulo} ({formato.upper()})",
        subtitle=recorte,
        period=periodo,
        simulado=base.get("simulado"),
    )
    quando = periodo_texto(periodo)
    resumo = (
        f"Arquivo {nome} pronto ({linhas} linhas{f', {quando}' if quando else ''}, {recorte}); "
        f"ele vai junto da sua resposta. {resumo_base}"
    )
    return resumo, artefato


def gerar_grafico(c: Cenario, args: dict[str, Any]) -> Saida:
    consulta = args["ferramenta"]
    if not _pode(c, consulta):
        raise ErroFerramenta("UNAUTHORIZED", SEM_ACESSO_RELATORIO)
    argumentos = dict(args.get("argumentos") or {})
    problemas = validar(c.catalogo.esquema(consulta), argumentos)
    if problemas:
        raise ErroFerramenta("INVALID_INPUT", "; ".join(problemas))
    resumo_base, base = FERRAMENTAS[consulta](c, argumentos)
    if base.get("kind") not in ("bars", "series"):
        raise ErroFerramenta("UNAUTHORIZED", "Esta consulta não vira gráfico.")
    titulo = args.get("titulo") or base["title"]
    periodo, area = base.get("period"), _recorte(c, argumentos)
    nome = nome_arquivo(f"grafico-{titulo}", _rotulo_periodo(periodo, c.hoje), "png")
    artefato = _arquivo(
        c,
        nome,
        "png",
        _linhas(base),
        title=titulo,
        subtitle=" · ".join(x for x in (periodo_texto(periodo), area) if x),
        period=periodo,
        simulado=base.get("simulado"),
    )
    resumo = f"Imagem {nome} pronta ({area}); ela vai junto da sua resposta. {resumo_base}"
    return resumo, artefato


FERRAMENTAS: dict[str, Callable[[Cenario, dict[str, Any]], Saida]] = {
    "gastos_por_periodo": gastos_por_periodo,
    "bloqueios_por_periodo": bloqueios_por_periodo,
    "economia_combustivel": economia_combustivel,
    "opcoes_filtro": opcoes_filtro,
    "nota_da_frota": nota_da_frota,
    "metas_status": metas_status,
    "ranking_filiais": ranking_filiais,
    "checklists_semana": checklists_semana,
    "chamados_resumo": chamados_resumo,
    "buscar_veiculo": buscar_veiculo,
    "ficha_veiculo": ficha_veiculo,
    "abastecimentos_veiculo": abastecimentos_veiculo,
    "precos_rede": precos_rede,
    "conciliacao_km": conciliacao_km,
    "fechamento_mes": fechamento_mes,
    "gerar_relatorio": gerar_relatorio,
    "gerar_grafico": gerar_grafico,
}
