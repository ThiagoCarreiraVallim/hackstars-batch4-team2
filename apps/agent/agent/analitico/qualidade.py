"""Regras baratas do grafo analítico, sem nova chamada ao modelo: validar a resposta,
refletir depois de erro de ferramenta e ler o sim/não da pessoa.

- `validar`: toda quantia (R$) e todo percentual da resposta precisa existir num artefato
  ou no texto de uma ferramenta deste turno (ou na pergunta da pessoa). A comparação respeita
  a precisão escrita: "R$ 1,2 mil" bate com 1.234,56; "R$ 1.234,56" só com 1.234,56.
- Uma volta de correção por turno (`MAX_REVALIDACOES`); duas viram pingue-pongue.
- `refletir`: no máximo 2 dicas por turno (`MAX_TENTATIVAS`), só para erro que o modelo
  consegue corrigir (argumento inválido, não encontrado, conflito).
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass

MAX_REVALIDACOES = 1
MAX_TENTATIVAS = 2
CORRIGIVEIS = {"INVALID_INPUT", "NOT_FOUND", "CONFLICT"}

_NUM = r"-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?"
_ESCALA = r"(?:\s*(mil|milh(?:ão|ao|ões|oes)|mi|bilh(?:ão|ao|ões|oes)|bi)\b)?"
_MOEDA = re.compile(rf"R\$\s*({_NUM}){_ESCALA}", re.IGNORECASE)
_PERCENTUAL = re.compile(rf"(?<![\w,.])({_NUM})\s*(?:%|por\s+cento)", re.IGNORECASE)
_UUID = re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.I)
_JARGAO = re.compile(r"\b(json|api|mcp|endpoint|structuredcontent|artefato|token)\b", re.I)


@dataclass(frozen=True)
class Quantia:
    tipo: str  # "moeda" ou "percentual"
    valor: float
    tolerancia: float
    texto: str


def _escala(palavra: str | None) -> float:
    if not palavra:
        return 1.0
    p = palavra.lower()
    if p == "mil":
        return 1e3
    if p.startswith("milh") or p == "mi":
        return 1e6
    return 1e9


def _ler(numero: str, escala: str | None) -> tuple[float, float]:
    """('1.234,5', None) -> (1234.5, 0.05): valor e meia unidade da última casa escrita."""
    inteiro, _, decimais = numero.replace(".", "").partition(",")
    valor = float(f"{inteiro}.{decimais}" if decimais else inteiro)
    fator = _escala(escala)
    passo = 10 ** -len(decimais) if decimais else 1.0
    return valor * fator, passo * fator / 2 + 1e-9


def quantias(texto: str) -> list[Quantia]:
    achadas: list[Quantia] = []
    for m in _MOEDA.finditer(texto):
        valor, tol = _ler(m.group(1), m.group(2))
        achadas.append(Quantia("moeda", valor, tol, m.group(0).strip()))
    for m in _PERCENTUAL.finditer(texto):
        valor, tol = _ler(m.group(1), None)
        achadas.append(Quantia("percentual", valor, tol, m.group(0).strip()))
    return achadas


def nao_conferem(
    texto: str, fontes: Iterable[tuple[str, float]], textos_fonte: Iterable[str] = ()
) -> list[str]:
    """As quantias da resposta que não existem em nenhuma fonte (artefato ou texto)."""
    conhecidas = [(t, abs(v)) for t, v in fontes]
    for t in textos_fonte:
        conhecidas += [(q.tipo, abs(q.valor)) for q in quantias(t)]
    faltando: list[str] = []
    for q in quantias(texto):
        if not any(t == q.tipo and abs(abs(q.valor) - v) <= q.tolerancia for t, v in conhecidas):
            faltando.append(q.texto)
    return list(dict.fromkeys(faltando))


def problemas_de_forma(texto: str, nomes_ferramentas: Iterable[str], limite: int) -> list[str]:
    problemas: list[str] = []
    if len(texto) > limite:
        problemas.append(f"a resposta tem {len(texto)} caracteres; o máximo é {limite}")
    if _UUID.search(texto):
        problemas.append("a resposta mostrou um identificador interno")
    citadas = sorted(n for n in set(nomes_ferramentas) if re.search(rf"\b{re.escape(n)}\b", texto))
    if citadas:
        problemas.append(f"a resposta citou nome interno de ferramenta ({', '.join(citadas)})")
    if _JARGAO.search(texto):
        problemas.append("a resposta usou termo técnico (API, JSON, token...)")
    return problemas


def reflexao_da_validacao(faltando: list[str], problemas: list[str]) -> str:
    partes = []
    if faltando:
        partes.append(
            "estes números não aparecem nos dados das ferramentas desta pergunta: "
            + "; ".join(faltando)
            + ". Use só os números que as ferramentas devolveram, sem fazer contas, ou "
            "consulte de novo"
        )
    partes += problemas
    return (
        "Refaça a resposta: "
        + "; ".join(partes)
        + ". Escreva em português simples, curto, com o período e o recorte."
    )


def reflexao_do_erro(ferramenta: str, titulo: str, texto_erro: str, tentativa: int) -> str:
    return (
        f"A consulta {titulo or ferramenta} ({ferramenta}) falhou (tentativa {tentativa} de "
        f"{MAX_TENTATIVAS}): {texto_erro.strip()[:400]}\n"
        "Leia o erro, corrija os argumentos (ids e datas vêm de outra consulta, como "
        "opcoes_filtro ou buscar_veiculo) e chame de novo. Se não der, explique à pessoa o que "
        "faltou, sem termos técnicos."
    )


def _limpo(texto: str) -> str:
    sem = unicodedata.normalize("NFD", texto.strip().casefold())
    return re.sub(r"[^a-z ]", "", "".join(c for c in sem if not unicodedata.combining(c))).strip()


SIM = {"sim", "s", "pode", "confirmo", "confirma", "ok", "pode sim", "sim pode", "isso", "aprovar"}
NAO = {"nao", "n", "cancela", "cancelar", "nao pode", "deixa", "negativo", "nao quero"}


def resposta_confirmacao(texto: str) -> bool | None:
    """True = sim, False = não, None = outra coisa (a pessoa mudou de assunto)."""
    limpo = _limpo(texto)
    if limpo in SIM:
        return True
    if limpo in NAO:
        return False
    return None


def afirmativo(resposta: object) -> bool:
    """O padrão é não: gravar precisa de um sim explícito."""
    if isinstance(resposta, bool):
        return resposta
    if isinstance(resposta, dict):
        return afirmativo(resposta.get("aprovado"))
    return isinstance(resposta, str) and resposta_confirmacao(resposta) is True
