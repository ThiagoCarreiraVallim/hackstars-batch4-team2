import logging

from agent.openrouter import avisar_sem_creditos, sem_creditos


class ErroHttp(Exception):
    def __init__(self, status_code: int):
        super().__init__(f"erro {status_code}")
        self.status_code = status_code


def test_sem_creditos_direto_e_pela_causa():
    assert sem_creditos(ErroHttp(402))
    assert not sem_creditos(ErroHttp(500))
    assert not sem_creditos(ValueError("x"))
    try:
        try:
            raise ErroHttp(402)
        except ErroHttp as interno:
            raise RuntimeError("grafo") from interno
    except RuntimeError as externo:
        assert sem_creditos(externo)


def test_avisar_sem_creditos(caplog):
    log = logging.getLogger("teste.openrouter")
    with caplog.at_level(logging.WARNING, logger="teste.openrouter"):
        avisar_sem_creditos(log, ErroHttp(500))
        assert not caplog.records
        avisar_sem_creditos(log, ErroHttp(402))
    assert "OpenRouter sem créditos" in caplog.text
