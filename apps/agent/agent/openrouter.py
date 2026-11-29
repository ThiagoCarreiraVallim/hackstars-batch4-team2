"""Erros do OpenRouter que merecem aviso próprio no log."""

import logging


def sem_creditos(exc: BaseException) -> bool:
    """True se a falha (ou a causa dela) é o 402 do OpenRouter: faltam créditos."""
    vistos: set[int] = set()
    atual: BaseException | None = exc
    while atual is not None and id(atual) not in vistos:
        vistos.add(id(atual))
        if getattr(atual, "status_code", None) == 402:
            return True
        atual = atual.__cause__ or atual.__context__
    return False


def avisar_sem_creditos(log: logging.Logger, exc: BaseException) -> None:
    """Loga o aviso de créditos (sem dados pessoais) quando a falha é um 402."""
    if sem_creditos(exc):
        log.warning("OpenRouter sem créditos (402): recarregue a conta ou reduza max_tokens")
