import asyncio
import sys


def pytest_asyncio_loop_factories(config, item):
    # o psycopg assíncrono (checkpointer Postgres) não roda no ProactorEventLoop do Windows
    if sys.platform == "win32":
        return {"selector": asyncio.SelectorEventLoop}
    return {"padrao": asyncio.new_event_loop}
