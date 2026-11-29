import hashlib
import json
from datetime import date

import httpx
import pytest
import respx

from agent.backend import HttpBackend, MockBackend, criar_backend
from agent.backend.mock import variantes_telefone
from agent.backend.modelos import (
    AtualizacaoAtendimento,
    Foto,
    NovaUtilizacao,
    NovoAtendimento,
    NovoChamado,
    NovoChecklist,
    NovoComprovante,
    NovoRegistroKm,
    Veiculo,
    normalizar_placa,
    placa_valida,
)
from agent.config import Settings

FOTO = Foto(base64="aGk=", sha256=hashlib.sha256(b"hi").hexdigest())


def test_placa():
    assert normalizar_placa("rqx-1a23") == "RQX1A23"
    assert placa_valida("ABC 1234")
    assert not placa_valida("12ABC")
    with pytest.raises(ValueError):
        Veiculo(
            id="x",
            placa="xx",
            marca="a",
            modelo="b",
            ano=2020,
            filial_id="f",
            contrato="proprio",
            situacao="ativo",
            km_atual=1,
        )


def test_variantes_telefone():
    assert variantes_telefone("+55 66 99999-0001") == {"5566999990001", "556699990001"}
    assert variantes_telefone("556699990001") == {"556699990001", "5566999990001"}


def test_criar_backend():
    assert isinstance(criar_backend(Settings(backend_modo="mock")), MockBackend)
    assert isinstance(
        criar_backend(Settings(backend_modo="http", backend_url="http://api")), HttpBackend
    )
    with pytest.raises(ValueError):
        criar_backend(Settings(backend_modo="http", backend_url=""))
    with pytest.raises(ValueError):
        criar_backend(Settings(backend_modo="ftp"))


async def test_mock_consultas():
    b = MockBackend()
    joao = await b.pessoa_por_telefone("556699990001")  # sem o nono dígito
    assert joao is not None and joao.nome.startswith("João") and joao.simulado
    assert await b.pessoa_por_telefone("5511900000000") is None
    assert (await b.veiculo_do_condutor(joao.id)).placa == "RQX1A23"
    assert (await b.veiculo_por_placa("rqx-1a23")).id == "v-hilux"
    assert await b.veiculo_por_placa("ZZZ9Z99") is None
    assert len(await b.veiculos_da_filial("f-sinop")) == 5
    assert len(await b.filiais()) == 3
    assert (await b.filial("f-sinop")).cidade == "Sinop"
    assert (await b.ultimo_checklist("v-hilux")).km == 47950
    assert await b.ultimo_checklist("v-toro") is None
    assert len(await b.abastecimentos("v-hilux", date(2026, 11, 10))) == 3
    assert len(await b.chamados(aberto_por=joao.id)) == 1
    assert len(await b.multas(condutor_id=joao.id)) == 1
    assert len(await b.revisoes("v-hilux")) == 1


async def test_mock_gravacoes_idempotentes():
    b = MockBackend()
    km = NovoRegistroKm(veiculo_id="v-hilux", condutor_id="p-joao", km=48300, id_mensagem="w1")
    r1 = await b.registrar_km(km)
    r2 = await b.registrar_km(km)
    assert r1.id == r2.id and len(b.registros_km) == 1
    assert (await b.veiculo_por_placa("RQX1A23")).km_atual == 48300

    ch = NovoChamado(
        veiculo_id="v-hilux",
        aberto_por="p-joao",
        categoria="pneus",
        descricao="furou",
        foto=FOTO,
        id_mensagem="w2",
    )
    c1 = await b.abrir_chamado(ch)
    assert (await b.abrir_chamado(ch)).id == c1.id
    assert c1.canal == "whatsapp" and c1.status == "aberto"

    co = NovoComprovante(
        veiculo_id="v-hilux", condutor_id="p-joao", observacao="nota", id_mensagem="w3"
    )
    k1 = await b.registrar_comprovante(co)
    assert (await b.registrar_comprovante(co)).id == k1.id
    assert len(b.comprovantes) == 1


VEICULO = {
    "id": "v1",
    "placa": "RQX1A23",
    "marca": "Toyota",
    "modelo": "Hilux",
    "ano": 2024,
    "filial_id": "f1",
    "condutor_id": "p1",
    "contrato": "localiza",
    "situacao": "ativo",
    "km_atual": 100,
}


@respx.mock
async def test_http_backend():
    base = "http://api.test"
    respx.get(f"{base}/pessoas", params={"telefone": "5566999990001"}).respond(
        json={
            "id": "p1",
            "nome": "Fulano",
            "telefone": "5566999990001",
            "papel": "condutor",
            "filial_id": "f1",
            "cpf": "52998224725",
        }
    )
    respx.get(f"{base}/pessoas", params={"telefone": "5500"}).respond(404)
    respx.get(f"{base}/filiais").respond(json=[{"id": "f1", "nome": "F", "cidade": "Sinop"}])
    respx.get(f"{base}/filiais/f1").respond(json={"id": "f1", "nome": "F", "cidade": "Sinop"})
    respx.get(f"{base}/filiais/f1/veiculos").respond(json=[VEICULO])
    respx.get(f"{base}/veiculos", params={"condutor_id": "p1"}).respond(json=[VEICULO])
    respx.get(f"{base}/veiculos", params={"condutor_id": "p2"}).respond(json=[])
    respx.get(f"{base}/veiculos/placa/RQX1A23").respond(json=VEICULO)
    respx.get(f"{base}/veiculos/v1/checklists/ultimo").respond(404)
    respx.get(f"{base}/veiculos/v1/abastecimentos", params={"desde": "2026-11-01"}).respond(
        json=[
            {
                "id": "a1",
                "veiculo_id": "v1",
                "data": "2026-11-02T10:00:00-04:00",
                "posto": "P",
                "litros": 40,
                "valor": 250,
            }
        ]
    )
    respx.get(f"{base}/veiculos/v1/revisoes").respond(json=[])
    respx.get(f"{base}/chamados").respond(json=[])
    respx.get(f"{base}/multas").respond(json=[])
    rota_km = respx.post(f"{base}/km-registros").respond(
        json={
            "id": "k1",
            "veiculo_id": "v1",
            "condutor_id": "p1",
            "km": 200,
            "id_mensagem": "w1",
            "registrado_em": "2026-11-28T10:00:00Z",
        }
    )
    respx.post(f"{base}/chamados").respond(
        json={
            "id": "c1",
            "aberto_por": "p1",
            "canal": "whatsapp",
            "categoria": "pneus",
            "prioridade": "media",
            "status": "aberto",
            "descricao": "furou",
            "aberto_em": "2026-11-28T10:00:00Z",
        }
    )
    respx.post(f"{base}/abastecimentos/comprovantes").respond(
        json={
            "id": "x1",
            "veiculo_id": "v1",
            "condutor_id": "p1",
            "observacao": "nota",
            "id_mensagem": "w3",
            "registrado_em": "2026-11-28T10:00:00Z",
        }
    )

    b = HttpBackend(base, token="t")
    assert (await b.pessoa_por_telefone("+55 66 99999-0001")).nome == "Fulano"
    assert await b.pessoa_por_telefone("5500") is None
    assert (await b.filiais())[0].id == "f1"
    assert (await b.filial("f1")).cidade == "Sinop"
    assert len(await b.veiculos_da_filial("f1")) == 1
    assert (await b.veiculo_do_condutor("p1")).placa == "RQX1A23"
    assert await b.veiculo_do_condutor("p2") is None
    assert (await b.veiculo_por_placa("rqx-1a23")).id == "v1"
    assert await b.ultimo_checklist("v1") is None
    assert len(await b.abastecimentos("v1", date(2026, 11, 1))) == 1
    assert await b.revisoes("v1") == []
    assert await b.chamados(veiculo_id="v1") == []
    assert await b.multas(condutor_id="p1") == []
    km = await b.registrar_km(
        NovoRegistroKm(veiculo_id="v1", condutor_id="p1", km=200, id_mensagem="w1")
    )
    assert km.id == "k1"
    pedido = rota_km.calls.last.request
    assert pedido.headers["Idempotency-Key"] == "w1"
    assert pedido.headers["Authorization"] == "Bearer t"
    assert b'"origem":"whatsapp"' in pedido.content.replace(b" ", b"")
    ch = await b.abrir_chamado(
        NovoChamado(
            veiculo_id="v1",
            aberto_por="p1",
            categoria="pneus",
            descricao="furou",
            foto=FOTO,
            id_mensagem="w2",
        )
    )
    assert ch.id == "c1"
    co = await b.registrar_comprovante(
        NovoComprovante(veiculo_id="v1", condutor_id="p1", observacao="nota", id_mensagem="w3")
    )
    assert co.id == "x1"
    await b.aclose()


@respx.mock
async def test_http_backend_erro():
    respx.get("http://api.test/filiais/f1").respond(500)
    b = HttpBackend("http://api.test")
    with pytest.raises(httpx.HTTPStatusError):
        await b.filial("f1")


async def test_mock_apelido_de_telefone_real():
    from agent.backend import criar_backend
    from agent.config import Settings

    s = Settings(mock_telefones="5565988887777=p-thiago, lixo, =x")
    assert s.mapa_mock_telefones == {"5565988887777": "p-thiago"}
    b = criar_backend(s)
    p = await b.pessoa_por_telefone("556588887777")  # sem o nono dígito
    assert p is not None and p.id == "p-thiago" and p.telefone == "556588887777"
    assert (await b.veiculo_do_condutor(p.id)).modelo == "Polo"
    assert (
        await MockBackend(apelidos={"5565911112222": "nao-existe"}).pessoa_por_telefone(
            "5565911112222"
        )
        is None
    )


@respx.mock
async def test_http_backend_os_checklist_utilizacao():
    base = "http://api.test"
    agora = "2026-11-28T08:20:00-04:00"
    os_json = {"id": "a1", "codigo": "OS-1", "pessoa_id": "p1", "aberto_em": agora}
    rota_os = respx.post(f"{base}/atendimentos").respond(json=os_json)
    rota_patch = respx.patch(f"{base}/atendimentos/a1").respond(
        json={**os_json, "situacao": "resolvido"}
    )
    respx.post(f"{base}/checklists").respond(
        json={"id": "ck1", "veiculo_id": "v1", "condutor_id": "p1", "realizado_em": agora, "km": 1}
    )
    respx.post(f"{base}/utilizacoes").respond(
        json={
            "id": "u1",
            "veiculo_id": "v1",
            "condutor_id": "p1",
            "tipo": "saida",
            "km": 5,
            "combustivel": "C",
            "id_mensagem": "w3",
            "registrado_em": agora,
        }
    )
    b = HttpBackend(base)
    at = await b.abrir_atendimento(NovoAtendimento(pessoa_id="p1", id_mensagem="w1"))
    assert at.codigo == "OS-1" and rota_os.calls.last.request.headers["Idempotency-Key"] == "w1"
    at = await b.atualizar_atendimento("a1", AtualizacaoAtendimento(situacao="resolvido"))
    assert at.situacao == "resolvido"
    assert json.loads(rota_patch.calls.last.request.content) == {"situacao": "resolvido"}
    ck = await b.registrar_checklist(
        NovoChecklist(veiculo_id="v1", condutor_id="p1", id_mensagem="w2")
    )
    assert ck.id == "ck1"
    u = await b.registrar_utilizacao(
        NovaUtilizacao(
            veiculo_id="v1",
            condutor_id="p1",
            tipo="saida",
            km=5,
            combustivel="C",
            id_mensagem="w3",
        )
    )
    assert u.id == "u1"
    await b.aclose()


async def test_mock_os_numeracao_e_erro():
    b = MockBackend()
    a1 = await b.abrir_atendimento(NovoAtendimento(pessoa_id="p-joao", id_mensagem="x1"))
    a2 = await b.abrir_atendimento(NovoAtendimento(pessoa_id="p-joao", id_mensagem="x2"))
    assert a1.codigo.endswith("-0001") and a2.codigo.endswith("-0002")
    assert (await b.abrir_atendimento(NovoAtendimento(pessoa_id="p", id_mensagem="x1"))).id == a1.id
    with pytest.raises(KeyError):
        await b.atualizar_atendimento("nao-existe", AtualizacaoAtendimento())
