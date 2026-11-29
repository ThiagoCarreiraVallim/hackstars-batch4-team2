import pytest

import rpa_prime
from conftest import linha, tabela_html


class PaginaFalsa:
    """Imita o popup do Playwright: cada clique em 'próxima' troca o HTML."""

    def __init__(self, modo, htmls):
        self.modo = modo
        self.htmls = htmls
        self.i = 0
        self.cliques = 0
        self.len_todos = False

    def evaluate(self, script, arg=None):
        if script == rpa_prime.JS_MODO:
            return self.modo
        if script == rpa_prime.JS_DATATABLES_TUDO:
            self.len_todos = True
            return None
        if script == rpa_prime.JS_PROXIMA:
            tem = self.i + 1 < len(self.htmls)
            if arg and tem:
                self.i += 1
                self.cliques += 1
            return tem
        raise AssertionError("script inesperado")

    def content(self):
        return self.htmls[self.i]

    def wait_for_load_state(self, *_a, **_k):
        pass

    def wait_for_timeout(self, _ms):
        pass


def paginas(n):
    return [tabela_html([linha(i * 10 + j) for j in range(2)]) for i in range(n)]


def test_modo_paginacao_usa_o_script():
    assert rpa_prime.modo_paginacao(PaginaFalsa("servidor", [""])) == "servidor"


def test_unica_devolve_uma_pagina():
    pg = PaginaFalsa("unica", paginas(3))
    assert rpa_prime.coletar_paginas(pg) == [pg.htmls[0]]
    assert pg.cliques == 0


def test_datatables_pede_todas_as_linhas_sem_clicar():
    pg = PaginaFalsa("datatables", paginas(1))
    assert len(rpa_prime.coletar_paginas(pg)) == 1
    assert pg.len_todos and pg.cliques == 0


def test_servidor_percorre_ate_nao_ter_proxima():
    pg = PaginaFalsa("servidor", paginas(4))
    assert rpa_prime.coletar_paginas(pg, max_paginas=200) == pg.htmls
    assert pg.cliques == 3


def test_servidor_respeita_limite_e_avisa(capsys):
    pg = PaginaFalsa("servidor", paginas(5))
    assert len(rpa_prime.coletar_paginas(pg, max_paginas=2)) == 2
    assert "limite de 2" in capsys.readouterr().out


def test_servidor_para_se_a_pagina_nao_muda(capsys):
    h = paginas(1)[0]
    pg = PaginaFalsa("servidor", [h, h, h])
    assert len(rpa_prime.coletar_paginas(pg)) == 1
    assert "não mudou" in capsys.readouterr().out


def test_limite_vem_da_configuracao(monkeypatch):
    monkeypatch.setenv("PRIME_PRECOS_MAX_PAGINAS", "3")
    pg = PaginaFalsa("servidor", paginas(6))
    assert len(rpa_prime.coletar_paginas(pg)) == 3


def test_coletar_relatorio_devolve_modo_e_html():
    modo, htmls = rpa_prime.coletar_relatorio(PaginaFalsa("servidor", paginas(2)))
    assert modo == "servidor" and len(htmls) == 2


@pytest.mark.parametrize("opcoes,pedida,esperado", [(["TODAS", "São Paulo"], "sao paulo", "São Paulo"), (["A"], "B", None)])
def test_achar_cidade(opcoes, pedida, esperado):
    assert rpa_prime.achar_cidade(opcoes, pedida) == esperado
