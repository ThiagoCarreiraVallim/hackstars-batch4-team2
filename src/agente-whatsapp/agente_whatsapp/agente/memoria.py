"""Memória da conversa (checkpointer do LangGraph).

Com `CHECKPOINT_DB_URL` preenchida, o histórico de cada número e o registro pendente de
confirmação ficam no Postgres e sobrevivem a reinícios. Sem ela, ficam só em memória
(desenvolvimento e testes).
"""

import asyncio
import sys
from collections.abc import Awaitable, Callable

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import MemorySaver

from agente_whatsapp.config import Settings

Fechar = Callable[[], Awaitable[None]]


async def _nada() -> None:
    return None


async def criar_checkpointer(settings: Settings) -> tuple[BaseCheckpointSaver, Fechar]:
    """Devolve o checkpointer e a função que libera as conexões."""
    if not settings.checkpoint_db_url:
        return MemorySaver(), _nada

    from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
    from psycopg.rows import dict_row
    from psycopg_pool import AsyncConnectionPool

    pool = AsyncConnectionPool(
        conninfo=settings.checkpoint_db_url,
        min_size=1,
        max_size=settings.checkpoint_db_pool,
        open=False,
        # exigido pelo AsyncPostgresSaver: autocommit, sem prepared statements, linhas como dict
        kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},
    )
    await pool.open(wait=True, timeout=15)
    saver = AsyncPostgresSaver(pool)
    await saver.setup()  # cria/migra as tabelas checkpoint* (idempotente)
    return saver, pool.close


def preparar_loop_windows() -> None:
    """O psycopg assíncrono não roda no ProactorEventLoop padrão do Windows."""
    if sys.platform == "win32":  # pragma: no cover - depende do SO
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
