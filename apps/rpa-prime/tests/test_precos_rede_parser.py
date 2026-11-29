import pytest

import precos_rede_parser as p
from conftest import CABECALHO, linha, tabela_html


def test_extrai_cabecalho_e_linhas_normalizando_espacos():
    html = tabela_html([["00000000000001", "  Posto   Teste 1 ", "Cidade A", "MT", "01/05/2026 10:00", "5,99"]])
    linhas = p.extrair_tabela_html(html)
    assert linhas[0] == CABECALHO
    assert linhas[1][1] == "Posto Teste 1"
    assert len(linhas) == 2


def test_tabela_sem_cnpj_e_ignorada():
    assert p.extrair_tabela_html("<table><tr><th>A</th></tr><tr><td>1</td></tr></table>") == []
    assert p.extrair_tabela_html("") == []


def test_linha_de_paginacao_e_rodape_ficam_de_fora():
    extra = "<tr><td colspan='6'>1 2 3</td></tr><tr><td>Total</td><td>2</td></tr>"
    linhas = p.extrair_tabela_html(tabela_html([linha(1), linha(2)], extra=extra))
    assert len(linhas) == 3


def test_script_ignorado_e_tabela_aninhada_e_br():
    html = (
        "<script>var x='<table>';</script><table><tr><th>CNPJ</th><th>Nome</th></tr>"
        "<tr><td>12.345.678/0001-90</td><td>Posto<br>Teste<table><tr><td>x</td></tr></table></td></tr></table>"
    )
    linhas = p.extrair_tabela_html(html)
    assert linhas[1][0] == "12.345.678/0001-90"
    assert linhas[1][1].startswith("Posto Teste")


def test_escolhe_a_tabela_com_mais_postos():
    html = tabela_html([linha(1)]) + tabela_html([linha(2), linha(3)])
    assert len(p.extrair_tabela_html(html)) == 3


def test_html_malformado_fecha_tabela_aberta():
    html = "<table><tr><th>CNPJ<tr><td>00000000000001"
    assert p.extrair_tabela_html(html)[1] == ["00000000000001"]


def test_consolida_tres_paginas_mantendo_o_mais_recente():
    p1 = [CABECALHO, linha(1), linha(2, preco="1,00", data="01/05/2026 08:00")]
    p2 = [CABECALHO, linha(3), linha(2, preco="2,00", data="02/05/2026 08:00:00")]
    p3 = [CABECALHO, linha(4, cidade="Cidade B"), linha(1, preco="9,99", data="01/05/2026 09:00")]
    linhas, m = p.consolidar([p1, p2, p3])
    assert linhas[0] == CABECALHO
    por_cnpj = {r[0]: r for r in linhas[1:]}
    assert len(por_cnpj) == 4
    assert por_cnpj["00000000000002"][5] == "2,00"
    assert por_cnpj["00000000000001"][5] == "5,99"  # a repetição é mais antiga
    assert m == {
        "paginas": 3,
        "linhas_lidas": 6,
        "postos_unicos": 4,
        "duplicados": 2,
        "sem_cnpj": 0,
        "cidades": 2,
        "ufs": ["MT"],
    }


def test_empate_ou_data_invalida_mantem_a_primeira():
    a = linha(1, preco="1,00")
    b = linha(1, preco="2,00")
    c = linha(2, preco="1,00", data="invalida")
    d = linha(2, preco="2,00", data="02/05/2026 10:00")
    linhas, _ = p.consolidar([[CABECALHO, a, c], [CABECALHO, b, d]])
    precos = {r[0]: r[5] for r in linhas[1:]}
    assert precos == {"00000000000001": "1,00", "00000000000002": "1,00"}


def test_cabecalho_diferente_levanta_erro_so_com_nomes_de_coluna():
    with pytest.raises(ValueError) as e:
        p.consolidar([[CABECALHO, linha(1)], [["CNPJ", "OUTRA"], ["00000000000009", "valor secreto"]]])
    assert "OUTRA" in str(e.value)
    assert "valor secreto" not in str(e.value)


def test_linha_sem_cnpj_conta_e_paginas_vazias_sao_puladas():
    linhas, m = p.consolidar([[], [CABECALHO, ["", "Posto Teste 9", "Cidade A", "MT", "", ""], linha(1)]])
    assert m["sem_cnpj"] == 1 and m["postos_unicos"] == 1 and m["paginas"] == 2
    assert len(linhas) == 2


def test_sem_paginas_devolve_vazio():
    linhas, m = p.consolidar([])
    assert linhas == [] and m["postos_unicos"] == 0 and m["cidades"] == 0 and m["ufs"] == []


def test_sem_coluna_cidade_nem_data():
    cab = ["CNPJ", "POSTO"]
    linhas, m = p.consolidar([[cab, ["00000000000001", "A"], ["00000000000001", "B"]]])
    assert m["duplicados"] == 1 and m["cidades"] == 0 and linhas[1][1] == "A"


def test_resumo_e_aviso():
    m = {"paginas": 7, "linhas_lidas": 683, "postos_unicos": 652, "duplicados": 31, "sem_cnpj": 0, "cidades": 14, "ufs": ["MT"]}
    assert p.resumo_log(m, "servidor") == (
        "Preços da rede: modo=servidor páginas=7 linhas=683 postos=652 duplicados=31 cidades=14 ufs=MT"
    )
    assert p.aviso_poucos_postos(m) is None
    assert "poucos postos" in p.aviso_poucos_postos({**m, "postos_unicos": 100})
    assert "ufs=-" in p.resumo_log({**m, "ufs": []}, "unica")
