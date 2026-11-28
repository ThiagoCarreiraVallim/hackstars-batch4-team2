from datetime import datetime, time

from agent.core.contexto import FUSO_MT
from agent.core.regras import (
    PADRAO,
    Anterior,
    Parametros,
    SetorFrota,
    Tentativa,
    checar,
    codigo_do_texto,
    faixa_litros,
)


def mt(dia: int, h: int, m: int = 0) -> datetime:
    return datetime(2026, 11, dia, h, m, tzinfo=FUSO_MT)


ULTIMO = Anterior(mt(21, 7, 48), 41.2, 17_910)


def codigos(vs) -> list[str]:
    return [v.codigo for v in vs]


def rodar(t: Tentativa, hist=None, tanque=52.0):
    return checar(t, [ULTIMO] if hist is None else hist, modelo="Polo", tanque=tanque)


def test_codigo_do_texto():
    assert codigo_do_texto("MÉDIA/KM VEÍCULO FORA DE RESTRIÇÃO") == "media_km"
    assert codigo_do_texto("CAPACIDADE DE TANQUE EXCEDIDA") == "capacidade_tanque"
    assert codigo_do_texto("PERÍODO/DATA/HORA RESTRITOS") == "horario"
    assert codigo_do_texto("TEMPO DE INTERVALO DO CONDUTOR EXCEDIDO") == "intervalo"
    assert codigo_do_texto("QUANTIDADE DE ABASTECIMENTOS EXCEDIDA") == "quantidade_dia"
    assert codigo_do_texto("KM INCORRETO") == "km_incorreto"
    assert codigo_do_texto("outra coisa") is None
    assert codigo_do_texto(None) is None


def test_parametros():
    assert Parametros.de_janela("06:00-20:00").inicio == time(6)
    assert PADRAO.tanque("Strada Freedom", None) == 58
    assert PADRAO.tanque("Polo", 50) == 50  # cadastro manda
    assert PADRAO.tanque("Hilux", None) is None
    assert PADRAO.faixa("Gasolina") == (9.0, 13.0)
    assert PADRAO.faixa(None) is None and PADRAO.faixa("flex") is None


def test_tudo_certo():
    assert rodar(Tentativa(mt(28, 8, 12), 30, 18_240, "gasolina")) == []
    assert rodar(Tentativa(mt(28, 8)), hist=[]) == []


def test_capacidade_e_media_do_polo():
    vs = rodar(Tentativa(mt(28, 8, 12), 60, 18_240, "gasolina"))
    assert codigos(vs) == ["capacidade_tanque", "media_km"]
    assert "60 L" in vs[0].explicacao and "52 L" in vs[0].explicacao
    assert "5.5 km/l" in vs[1].explicacao and "26 a 36 L" in vs[1].o_que_fazer
    assert vs[1].acionar_frota and vs[0].mensagem_prime == "CAPACIDADE DE TANQUE EXCEDIDA"


def test_horario():
    (v,) = rodar(Tentativa(mt(28, 21, 30)))
    assert v.codigo == "horario" and v.libera_em == mt(29, 5)
    (v,) = rodar(Tentativa(mt(28, 4, 10)))
    assert v.libera_em == mt(28, 5)


def test_intervalo_e_quantidade():
    hist = [Anterior(mt(28, h), 10, None) for h in (5, 7, 9)]
    vs = rodar(Tentativa(mt(28, 10)), hist=hist)
    assert codigos(vs) == ["intervalo", "quantidade_dia"]
    assert vs[0].libera_em == mt(28, 11) and vs[1].libera_em == mt(29, 5)


def test_km_incorreto():
    (v,) = rodar(Tentativa(mt(28, 8), 30, 17_000, "gasolina"))
    assert v.codigo == "km_incorreto" and "17.910 km" in v.explicacao


def test_media_sem_faixa_de_litros():
    # rodou 2 km e quer 30 L: não há litragem que passe
    (v,) = rodar(Tentativa(mt(28, 8), 30, 17_912, "gasolina"))
    assert v.codigo == "media_km" and "passa com" not in v.o_que_fazer


def test_faixa_litros():
    assert faixa_litros(330, "gasolina", 52) == (26, 36)
    assert faixa_litros(800, "gasolina", 52) is None  # nem o tanque cheio passa na média
    assert faixa_litros(0, "gasolina", 52) is None
    assert faixa_litros(330, "flex", 52) is None


def test_setor_frota():
    s = SetorFrota.de_texto(" (66) 0000-0000 ", "07:00-11:30,13:00-17:00")
    assert s.contato == "(66) 0000-0000"
    assert s.atendendo(mt(27, 8)) and not s.atendendo(mt(27, 12))
    assert not s.atendendo(mt(28, 8))  # sábado
    assert s.proximo_turno(mt(27, 12)) == mt(27, 13)
    assert s.proximo_turno(mt(28, 8)) == mt(30, 7)  # segunda
    assert "seg a sex, 07:00 às 11:30 e 13:00 às 17:00" == s.horario_texto()
    assert SetorFrota.de_texto("", "").turnos == SetorFrota().turnos
