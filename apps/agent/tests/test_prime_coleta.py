"""Coleta do Prime sem rede: respx simula a API; dados simulados."""

import csv
import logging
import sqlite3
from datetime import date

import httpx
import pytest
import respx

from agent.prime import coleta
from agent.prime.coleta import (
    ClientePrime,
    Empresa,
    ErroPrime,
    blocos_mensais,
    codigo_da_linha,
    executar,
    ler_config,
    ler_pagina,
    para_data_iso,
    para_numero,
)

API = "https://prime.teste/api"
CHAVE = "CHAVESIMULADA0000000000000000000000000001"
ENV = {
    "PRIME_EMPRESAS": "9001=Empresa Teste, 9002=Outra",
    "PRIME_CHAVE_9001": CHAVE,
    "PRIME_API_URL": API,
    "PRIME_DATA_INICIO": "2026-01-01",
    "PRIME_PAUSA_S": "0",
}


def abastecimento(codigo, data="15/01/2026", status="OK", valor="100,50"):
    return {
        "codAbastecimento": codigo,
        "data": data,
        "hora": "10:00:00",
        "placa": "ABC1D23",
        "status": status,
        "valor": valor,
        "quantidadeLitros": "16,5",
        "condutor": "Condutor Simulado",
    }


class ApiFalsa:
    """Responde por mês (data1) com os abastecimentos cadastrados; 2 por página."""

    def __init__(self, router):
        self.meses: dict[str, list[dict]] = {}
        self.pedidos: list[dict] = []
        router.get(f"{API}/abastecimento/novo/bydata").mock(side_effect=self.bydata)
        router.get(f"{API}/veiculo/9001/{CHAVE}").mock(
            return_value=httpx.Response(200, json=[{"cod_veiculo": 1, "placa_veiculo": "ABC1D23"}])
        )
        router.get(f"{API}/condutor/9001/{CHAVE}").mock(
            return_value=httpx.Response(200, json=[{"reg_condutor": 7, "nm_condutor": "Simulado"}])
        )

    def bydata(self, request):
        params = dict(request.url.params)
        self.pedidos.append(params)
        mes = params["data1"][:2] + params["data1"][6:]  # MM-DD-AAAA -> MMAAAA
        linhas = self.meses.get(mes, [])
        pagina = int(params["pagina"])
        total = max(1, -(-len(linhas) // 2))
        return httpx.Response(
            200,
            json=[
                {
                    "pagina_atual": pagina,
                    "total_paginas": total,
                    "abastecimentos": linhas[(pagina - 1) * 2 : pagina * 2],
                }
            ],
        )


def config(tmp_path, **extra):
    return ler_config({**ENV, "PRIME_DADOS_DIR": str(tmp_path), **extra})


def contar(tmp_path, tabela):
    with sqlite3.connect(tmp_path / "prime.sqlite") as conexao:
        return conexao.execute(f"SELECT COUNT(*) FROM {tabela}").fetchone()[0]


def test_config():
    cfg = ler_config(ENV)
    assert [e.codigo for e in cfg.empresas] == ["9001"]
    assert cfg.empresas[0].pasta == "9001 - Empresa Teste"
    assert cfg.sem_chave == ("9002",)
    assert cfg.data_inicio == date(2026, 1, 1) and cfg.sobreposicao_dias == 7
    with pytest.raises(ValueError):
        ler_config({"PRIME_EMPRESAS": "abc=x"})
    assert ler_config({}).empresas == ()


def test_exemplo_da_documentacao_e_recusado(monkeypatch, tmp_path, caplog):
    with pytest.raises(ValueError, match="exemplo"):
        ler_config({"PRIME_EMPRESAS": "1001=Empresa A", "PRIME_CHAVE_1001": CHAVE})
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("PRIME_EMPRESAS", "1001=Empresa A,1002=Empresa B")
    with caplog.at_level(logging.ERROR):
        assert coleta.main([], dormir=lambda s: None) == 2
    assert "exemplo" in caplog.text


def test_conversoes():
    assert para_numero("1.234,56") == 1234.56
    assert para_numero("40.5") == 40.5
    assert para_numero(12) == 12.0
    assert para_numero("") is None and para_numero("abc") is None
    assert para_data_iso("15/01/2026") == "2026-01-15"
    assert para_data_iso("x") is None
    assert (
        codigo_da_linha(
            {"reg_condutor": "", "matricula_condutor": 5}, ("reg_condutor", "matricula_condutor")
        )
        == "5"
    )
    assert codigo_da_linha({"a": 1}, ("x",)).startswith("sem-codigo:")


def test_blocos_mensais():
    assert list(blocos_mensais(date(2025, 12, 20), date(2026, 2, 3))) == [
        (date(2025, 12, 20), date(2026, 1, 1)),
        (date(2026, 1, 1), date(2026, 2, 1)),
        (date(2026, 2, 1), date(2026, 2, 3)),
    ]


def test_ler_pagina():
    assert ler_pagina({"abastecimentos": [{"a": 1}], "total_paginas": 3}) == ([{"a": 1}], 3)
    assert ler_pagina([{"codAbastecimento": 1}]) == ([{"codAbastecimento": 1}], 1)
    assert ler_pagina([]) == ([], 1)
    with pytest.raises(ErroPrime):
        ler_pagina({"outra": 1})


@respx.mock
def test_coleta_inicial_e_incremental(tmp_path):
    api = ApiFalsa(respx)
    api.meses["012026"] = [abastecimento(str(i)) for i in range(5)]
    api.meses["022026"] = [abastecimento("10", "02/02/2026")]
    cfg = config(tmp_path)

    [r] = executar(cfg, dormir=lambda s: None, hoje=date(2026, 2, 10))
    assert (r.abastecimentos_novos, r.abastecimentos_alterados) == (6, 0)
    assert (r.veiculos, r.condutores, r.erros) == (1, 1, [])
    assert r.inicio == date(2026, 1, 1) and r.coletado_ate == date(2026, 2, 10)
    assert contar(tmp_path, "abastecimentos") == 6
    assert len(api.pedidos) == 4  # janeiro em 3 páginas + fevereiro

    with sqlite3.connect(tmp_path / "prime.sqlite") as conexao:
        assert conexao.execute(
            "SELECT data, valor, litros FROM abastecimentos WHERE codigo = '0'"
        ).fetchone() == ("2026-01-15", 100.5, 16.5)

    # segunda rodada: só pede desde a última coleta menos 7 dias, sem duplicar
    api.pedidos.clear()
    api.meses["022026"] = [
        abastecimento("10", "02/02/2026", status="BLOQUEADA"),
        abastecimento("11", "09/02/2026"),
    ]
    [r] = executar(cfg, dormir=lambda s: None, hoje=date(2026, 2, 12))
    assert r.inicio == date(2026, 2, 3)
    assert {p["data1"] for p in api.pedidos} == {"02-03-2026"}
    assert (r.abastecimentos_novos, r.abastecimentos_alterados) == (1, 1)
    assert contar(tmp_path, "abastecimentos") == 7

    # CSV por empresa, com ';' e na ordem da data
    with (tmp_path / "9001 - Empresa Teste" / "abastecimentos.csv").open(encoding="utf-8-sig") as f:
        linhas = list(csv.DictReader(f, delimiter=";"))
    assert len(linhas) == 7 and linhas[-1]["codAbastecimento"] == "11"
    assert (tmp_path / "9001 - Empresa Teste" / "condutores.csv").exists()


@respx.mock
def test_desde_recoleta(tmp_path):
    api = ApiFalsa(respx)
    executar(config(tmp_path), dormir=lambda s: None, hoje=date(2026, 3, 5))
    api.pedidos.clear()
    executar(config(tmp_path), desde=date(2026, 1, 1), dormir=lambda s: None, hoje=date(2026, 3, 5))
    assert len(api.pedidos) == 3


def cliente(router, respostas, esperas):
    router.get(f"{API}/veiculo/9001/{CHAVE}").mock(side_effect=respostas)
    http = httpx.Client()
    return ClientePrime(Empresa("9001", "x", CHAVE), http, API, 0, esperas.append)


@respx.mock
def test_limite_de_requisicoes_espera_e_repete():
    esperas = []
    limite = {"Message": "Limite de requisições atingido. Tente novamente em alguns segundos."}
    c = cliente(
        respx,
        [httpx.Response(400, json=limite), httpx.Response(200, json=[{"cod_veiculo": 1}])],
        esperas,
    )
    assert c.veiculos() == [{"cod_veiculo": 1}]
    assert 30 in esperas


@respx.mock
def test_limite_persistente_desiste():
    limite = httpx.Response(429, json={})
    c = cliente(respx, [limite] * 3, [])
    c._max_esperas = 2
    with pytest.raises(ErroPrime, match="persistiu"):
        c.veiculos()


@respx.mock
def test_erro_da_api_nao_mostra_chave():
    c = cliente(respx, [httpx.Response(200, json={"Message": f"nao autorizado {CHAVE}"})], [])
    with pytest.raises(ErroPrime) as exc:
        c.veiculos()
    assert CHAVE not in str(exc.value) and "***" in str(exc.value)


@respx.mock
def test_sem_registros_e_falhas_de_rede():
    c = cliente(respx, [httpx.Response(200, json={"Message": "Nenhum registro encontrado"})], [])
    assert c.veiculos() == []

    c = cliente(
        respx,
        [httpx.ConnectError("x"), httpx.Response(500), httpx.Response(200, text="<html>")],
        [],
    )
    with pytest.raises(ErroPrime, match="3 tentativas"):
        c.veiculos()

    c = cliente(respx, [httpx.Response(200, json={"a": 1})], [])
    with pytest.raises(ErroPrime, match="formato"):
        c.veiculos()


@respx.mock
def test_falha_no_meio_guarda_o_que_veio(tmp_path):
    api = ApiFalsa(respx)
    api.meses["012026"] = [abastecimento("1")]
    original = api.bydata

    def falha_em_fevereiro(request):
        if request.url.params["data1"].startswith("02"):
            return httpx.Response(200, json={"Message": "nao autorizado"})
        return original(request)

    respx.get(f"{API}/abastecimento/novo/bydata").mock(side_effect=falha_em_fevereiro)
    respx.get(f"{API}/condutor/9001/{CHAVE}").mock(
        return_value=httpx.Response(200, json={"Message": "erro x"})
    )
    [r] = executar(config(tmp_path), dormir=lambda s: None, hoje=date(2026, 2, 10))
    assert r.abastecimentos_novos == 1 and r.coletado_ate == date(2026, 2, 1)
    assert r.condutores is None and len(r.erros) == 2
    # a próxima rodada recomeça perto de onde parou, não do início
    with sqlite3.connect(tmp_path / "prime.sqlite") as conexao:
        assert (
            conexao.execute("SELECT MAX(coletado_ate) FROM coletas").fetchone()[0] == "2026-02-01"
        )


def test_sem_empresas(tmp_path, caplog):
    with caplog.at_level(logging.WARNING):
        assert (
            executar(ler_config({"PRIME_EMPRESAS": "9002", "PRIME_DADOS_DIR": str(tmp_path)})) == []
        )
    assert "9002" in caplog.text


@respx.mock
def test_main(tmp_path, monkeypatch):
    ApiFalsa(respx)
    for chave, valor in {**ENV, "PRIME_DADOS_DIR": str(tmp_path)}.items():
        monkeypatch.setenv(chave, valor)
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text("PRIME_SOBREPOSICAO_DIAS=3\nLOG_LEVEL=INFO\n")
    assert coleta.ambiente()["PRIME_SOBREPOSICAO_DIAS"] == "3"
    assert coleta.main(["--empresas", "9001", "--sem-csv"], dormir=lambda s: None) == 0
    assert not (tmp_path / "9001 - Empresa Teste").exists()

    dormidas = []

    def dormir(segundos):
        dormidas.append(segundos)
        if segundos > 100:
            raise KeyboardInterrupt

    with pytest.raises(KeyboardInterrupt):
        coleta.main(["--loop"], dormir=dormir)
    assert dormidas[-1] == 6 * 3600

    monkeypatch.setenv("PRIME_EMPRESAS", "")
    assert coleta.main([], dormir=lambda s: None) == 1
