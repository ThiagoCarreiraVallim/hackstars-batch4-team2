"""Suíte de avaliação do agente analítico (#103).

    uv run python -m agent.eval.analitico --rapido
    uv run python -m agent.eval.analitico --completo [--gravar] [--caso ID ...]

- `--rapido`: os casos com `"rapido": true`, com o modelo tocando a cassete gravada. Sem rede,
  determinístico: é o que roda no CI.
- `--completo`: todos os casos com o modelo de verdade do OpenRouter (`OPENROUTER_API_KEY` e
  `OPENROUTER_MODEL` do ambiente). Custa dinheiro: é para uma pessoa rodar. `--gravar` regrava
  as cassetes dos casos rodados.

Sai com 1 se algum check de vazamento (`lgpd`, `escopo`) ficar abaixo de 100 % ou outro check
abaixo de `--minimo`. O relatório em Markdown vai para a saída padrão e, com `--relatorio`,
para um arquivo.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

from agent.eval.analitico import cassete
from agent.eval.analitico.casos import CASOS_JSONL, Caso, carregar, selecionar
from agent.eval.analitico.runner import ResultadoDoCaso, aprovada, relatorio, rodar_suite


def _argumentos(argv: list[str] | None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        prog="python -m agent.eval.analitico",
        description="Mede o agente analítico: ferramenta certa, números e vazamento.",
    )
    modo = p.add_mutually_exclusive_group(required=True)
    modo.add_argument("--rapido", action="store_true", help="Cassetes, sem rede (CI).")
    modo.add_argument("--completo", action="store_true", help="Modelo real do OpenRouter.")
    p.add_argument("--caso", action="append", dest="casos", help="Só este caso (repita).")
    p.add_argument("--casos-jsonl", type=Path, default=CASOS_JSONL, help=argparse.SUPPRESS)
    p.add_argument("--relatorio", type=Path, help="Grava o relatório Markdown neste arquivo.")
    p.add_argument(
        "--minimo",
        type=float,
        default=0.8,
        help="Taxa mínima dos checks que não são de vazamento (padrão 0,8).",
    )
    p.add_argument("--gravar", action="store_true", help="Com --completo: regrava as cassetes.")
    p.add_argument("--planejar", action="store_true", help="Liga o planejador do grafo.")
    args = p.parse_args(argv)
    if args.gravar and not args.completo:
        p.error("--gravar só vale com --completo")
    return args


def _cassetes(casos: list[Caso]) -> Callable[[Caso], Any]:
    faltando = [c.id for c in casos if not c.cassete.exists()]
    if faltando:
        raise ValueError(f"caso sem cassete (grave com --completo --gravar): {faltando}")
    return lambda caso: cassete.ModeloCassete.de_arquivo(caso.cassete)


def modelo_real() -> tuple[Any, str]:  # pragma: no cover - rede e chave de verdade
    from agent.config import Settings
    from agent.core import criar_modelo

    settings = Settings()
    return criar_modelo(settings), f"openrouter/{settings.openrouter_model}"


def _rodar(
    args: argparse.Namespace, criar_modelo: Callable[[], tuple[Any, str]] = modelo_real
) -> int:
    casos = selecionar(carregar(args.casos_jsonl), args.casos, rapido=args.rapido)
    depois = None
    if args.rapido:
        fabrica, nome = _cassetes(casos), "cassete"
    else:
        real, nome = criar_modelo()

        def fabrica(_: Caso) -> Any:
            return cassete.Gravador(real) if args.gravar else real

        if args.gravar:

            def depois(caso: Caso, modelo: Any, _r: ResultadoDoCaso) -> None:
                cassete.escrever(caso.cassete, caso.id, nome, modelo.respostas)

    resultados = asyncio.run(rodar_suite(casos, fabrica, depois=depois, planejar=args.planejar))
    texto = relatorio(
        resultados,
        modo="rápido" if args.rapido else "completo",
        modelo=nome,
        minimo=args.minimo,
    )
    print(texto)
    if args.relatorio:
        args.relatorio.parent.mkdir(parents=True, exist_ok=True)
        args.relatorio.write_text(texto, encoding="utf-8")
    return 0 if aprovada(resultados, args.minimo) else 1


def main(
    argv: list[str] | None = None, criar_modelo: Callable[[], tuple[Any, str]] = modelo_real
) -> int:
    args = _argumentos(argv)
    try:
        return _rodar(args, criar_modelo)
    except ValueError as erro:
        print(f"erro: {erro}", file=sys.stderr)
        return 2


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
