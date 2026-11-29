"""Idempotência dos avisos ativos (C1): o mesmo `id_evento` não sai duas vezes.

Sem `CHECKPOINT_DB_URL`, fica em memória (dev e testes); com ela, na tabela
`notificacoes_enviadas` do mesmo Postgres do checkpointer, e sobrevive a reinícios.
LGPD: a tabela guarda só `id_evento`, `tipo` e as datas; nunca telefone, nome ou texto.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Protocol

from agent.config import Settings

if TYPE_CHECKING:
    from psycopg_pool import AsyncConnectionPool


class RegistroNotificacoes(Protocol):
    async def reservar(self, id_evento: str, tipo: str) -> bool:
        """True = primeira vez; False = já reservado ou enviado."""
        ...

    async def marcar_enviada(self, id_evento: str) -> None: ...

    async def liberar(self, id_evento: str) -> None:
        """Apaga a reserva (envio falhou): a API pode reenviar o mesmo evento."""
        ...

    async def fechar(self) -> None: ...


class RegistroMemoria:
    def __init__(self) -> None:
        self.eventos: dict[str, tuple[str, datetime | None]] = {}
        self._trava = asyncio.Lock()

    async def reservar(self, id_evento: str, tipo: str) -> bool:
        async with self._trava:
            if id_evento in self.eventos:
                return False
            self.eventos[id_evento] = (tipo, None)
            return True

    async def marcar_enviada(self, id_evento: str) -> None:
        async with self._trava:
            if id_evento in self.eventos:
                self.eventos[id_evento] = (self.eventos[id_evento][0], datetime.now(UTC))

    async def liberar(self, id_evento: str) -> None:
        async with self._trava:
            if id_evento in self.eventos and self.eventos[id_evento][1] is None:
                del self.eventos[id_evento]

    async def fechar(self) -> None:
        return None


SQL_TABELA = """
CREATE TABLE IF NOT EXISTS notificacoes_enviadas (
  id_evento text PRIMARY KEY,
  tipo text NOT NULL,
  reservado_em timestamptz NOT NULL DEFAULT now(),
  enviado_em timestamptz
)
"""


class RegistroPostgres:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self.pool = pool

    @classmethod
    async def conectar(cls, url: str, tamanho: int = 2) -> RegistroPostgres:
        from psycopg_pool import AsyncConnectionPool

        pool = AsyncConnectionPool(
            conninfo=url, min_size=1, max_size=tamanho, open=False, kwargs={"autocommit": True}
        )
        await pool.open(wait=True, timeout=15)
        registro = cls(pool)
        await registro.setup()
        return registro

    async def setup(self) -> None:
        async with self.pool.connection() as conn:
            await conn.execute(SQL_TABELA)

    async def reservar(self, id_evento: str, tipo: str) -> bool:
        async with self.pool.connection() as conn:
            cur = await conn.execute(
                "INSERT INTO notificacoes_enviadas (id_evento, tipo) VALUES (%s, %s) "
                "ON CONFLICT DO NOTHING RETURNING id_evento",
                (id_evento, tipo),
            )
            return await cur.fetchone() is not None

    async def marcar_enviada(self, id_evento: str) -> None:
        async with self.pool.connection() as conn:
            await conn.execute(
                "UPDATE notificacoes_enviadas SET enviado_em = now() WHERE id_evento = %s",
                (id_evento,),
            )

    async def liberar(self, id_evento: str) -> None:
        async with self.pool.connection() as conn:
            await conn.execute(
                "DELETE FROM notificacoes_enviadas WHERE id_evento = %s AND enviado_em IS NULL",
                (id_evento,),
            )

    async def fechar(self) -> None:
        await self.pool.close()


async def criar_registro(settings: Settings) -> RegistroNotificacoes:
    if not settings.checkpoint_db_url:
        return RegistroMemoria()
    return await RegistroPostgres.conectar(settings.checkpoint_db_url)
