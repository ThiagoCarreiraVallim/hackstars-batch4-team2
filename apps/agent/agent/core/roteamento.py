"""Qual grafo responde a quem fala pelo WhatsApp (#101).

- condutor (papel `condutor` no cadastro): grafo do condutor, sem mudança;
- quem não é condutor (gestor de departamento, gestor de frota, diretoria): grafo analítico,
  depois do consentimento (#100);
- quem tem os dois (cadastro de condutor e usuário do sistema): começa no modo do papel do
  cadastro (`Pessoa.modo_gestor` da #40: gestor de filial, gestão de frota e diretoria
  começam no modo gestor) e troca com "modo gestor" ou "modo condutor".

No modo gestor, se a API não reconhecer a pessoa como usuário do sistema, ela segue no grafo
do condutor (que já tem as ferramentas de gestão da #40).
"""

from __future__ import annotations

import re
import unicodedata
from typing import Literal

from agent.backend.modelos import Pessoa

Modo = Literal["condutor", "gestor"]

# níveis que usam o assistente (#127); papel legado (admin_ti, financeiro) não entra
PAPEIS_ANALITICOS = frozenset({"gestor_filial", "gestao_frota", "diretoria"})

MSG_MODO_GESTOR = (
    "Pronto, *modo gestor*: pode perguntar sobre gastos, veículos, checklists e relatórios da "
    "sua área. Para falar do seu veículo, envie *modo condutor*."
)
MSG_MODO_CONDUTOR = (
    "Pronto, *modo condutor*: falo do seu veículo (km, abastecimento, checklist, chamados). "
    "Para voltar às consultas de gestão, envie *modo gestor*."
)
MSG_SEM_MODO_GESTOR = (
    "Este número não tem acesso às consultas de gestão. Sigo no modo condutor; se precisar do "
    "acesso, fale com a TI."
)


def comando_modo(texto: str) -> Modo | None:
    """'Modo gestor', 'modo condutor!' (sem acento, maiúsculas e pontuação)."""
    sem = unicodedata.normalize("NFD", texto.strip().casefold())
    limpo = re.sub(r"[^a-z ]", "", "".join(c for c in sem if not unicodedata.combining(c)))
    limpo = " ".join(limpo.split())
    if limpo == "modo gestor":
        return "gestor"
    if limpo == "modo condutor":
        return "condutor"
    return None


def papel_analitico(papeis: list[str]) -> bool:
    return any(p in PAPEIS_ANALITICOS for p in papeis)


def modo_padrao(pessoa: Pessoa) -> Modo:
    return "gestor" if pessoa.modo_gestor else "condutor"
