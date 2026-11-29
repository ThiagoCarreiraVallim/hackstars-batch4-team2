"""Contrato HttpBackend × apps/api: respostas no formato real da API (snake_case, CPF/CNH
mascarados, enums novos). Se a API mudar o formato, este teste quebra antes da demo."""

import hashlib
import json
from datetime import date
from pathlib import Path

import pytest
import respx

from agent.backend import HttpBackend, criar_backend
from agent.backend.base import JaAprovado
from agent.backend.modelos import (
    AprovacaoChecklist,
    AtualizacaoAtendimento,
    Foto,
    NovaUtilizacao,
    NovoAtendimento,
    NovoChamado,
    NovoChecklist,
    NovoComprovante,
    NovoRegistroKm,
)
from agent.config import Settings
from agent.core.formato import mascarar_cnh, mascarar_cpf

BASE = "http://api.test"
API = json.loads(
    (Path(__file__).parent / "fixtures" / "api_respostas.json").read_text(encoding="utf-8")
)
P = API["pessoa"]["id"]
V = API["veiculo"]["id"]
FOTO = Foto(base64="aGk=", sha256=hashlib.sha256(b"hi").hexdigest())


@respx.mock
async def test_consultas_no_formato_da_api():
    respx.get(f"{BASE}/pessoas", params={"telefone": "5566999990004"}).respond(json=API["pessoa"])
    respx.get(f"{BASE}/veiculos", params={"condutor_id": P}).respond(json=[API["veiculo"]])
    respx.get(f"{BASE}/veiculos/placa/ABC1D23").respond(json=API["veiculo_sem_contrato"])
    respx.get(f"{BASE}/veiculos/{V}/checklists/ultimo").respond(json=API["checklist"])
    respx.get(f"{BASE}/veiculos/{V}/abastecimentos", params={"desde": "2026-11-01"}).respond(
        json=API["abastecimentos"]
    )
    respx.get(f"{BASE}/veiculos/{V}/revisoes").respond(json=API["revisoes"])
    respx.get(f"{BASE}/chamados", params={"aberto_por": P}).respond(json=[API["chamado"]])
    respx.get(f"{BASE}/multas", params={"condutor_id": P}).respond(json=API["multas"])

    b = HttpBackend(BASE, token="token-de-servico")
    pessoa = await b.pessoa_por_telefone("+55 66 99999-0004")
    assert pessoa is not None and pessoa.cpf == "***.995.350-**" and pessoa.cnh == "*******9900"
    # máscara da API passa direto pelo formato do agente (não vira "***********")
    assert mascarar_cpf(pessoa.cpf) == "***.995.350-**"
    assert mascarar_cnh(pessoa.cnh) == "*******9900"
    assert pessoa.cnh_validade == date(2030, 8, 15)

    veiculo = await b.veiculo_do_condutor(P)
    assert veiculo.contrato == "locacao_americas" and veiculo.situacao == "sinistrado"
    assert veiculo.cartao.final == "5093"
    sem_contrato = await b.veiculo_por_placa("abc-1d23")
    assert sem_contrato.contrato is None and sem_contrato.capacidade_tanque_l is None

    ck = await b.ultimo_checklist(V)
    assert ck.km == 17890 and ck.itens_nok == []
    [ab] = await b.abastecimentos(V, date(2026, 11, 1))
    assert ab.status == "recusado" and ab.codigo_bloqueio == "capacidade_tanque"
    [rev] = await b.revisoes(V)
    assert rev.data_prevista == date(2026, 12, 15)
    [ch] = await b.chamados(aberto_por=P)
    assert ch.tem_foto and ch.canal == "whatsapp"
    [multa] = await b.multas(condutor_id=P)
    assert multa.valor == 130.16 and multa.prazo_recurso == date(2026, 12, 20)
    await b.aclose()


@respx.mock
async def test_cota_postos_e_regra_no_formato_da_api():
    cota = respx.get(f"{BASE}/pessoas/{P}/cota-combustivel", params={"mes": "2026-11"}).respond(
        json=API["cota_pessoa"]
    )
    postos = respx.get(
        f"{BASE}/postos", params={"produto": "diesel_s10", "cidade": "Sinop", "limite": "10"}
    ).respond(json=API["postos"])
    regra = respx.get(f"{BASE}/regras-abastecimento/vigente", params={"veiculo_id": V}).respond(
        json=API["regra_vigente"]
    )
    respx.get(f"{BASE}/veiculos", params={"condutor_id": P}).respond(json=[API["veiculo"]])
    b = HttpBackend(BASE, token="token-de-servico")

    veiculo = await b.veiculo_do_condutor(P)
    assert veiculo.prime.saldo_contratado == 1200 and veiculo.prime.saldo_restante == 430
    assert veiculo.prime.atualizado_em.isoformat() == "2026-11-27T12:10:00+00:00"

    c = await b.cota_pessoa(P, "2026-11")
    assert c.cota_litros_mes == 120 and c.restante_litros == 34.6 and c.situacao == "ok"
    assert "nome" not in API["cota_pessoa"] and "telefone" not in API["cota_pessoa"]

    [p1, p2] = await b.postos(produto="diesel_s10", cidade="Sinop", limite=10)
    assert p1.preco("diesel_s10").preco == 6.09 and p1.latitude == -11.86
    assert p2.endereco is None and p2.preco("gasolina") is None

    r = await b.regra_abastecimento_vigente(V)
    assert r.hora_inicio == "05:00" and r.intervalo_minimo_min == 120 and r.max_por_dia == 3
    assert r.faixas_km_l["diesel"].min == 5
    for rota in (cota, postos, regra):
        assert rota.called

    # 404 = sem dado
    respx.get(f"{BASE}/pessoas/x/cota-combustivel").respond(404)
    respx.get(f"{BASE}/regras-abastecimento/vigente", params={"veiculo_id": "x"}).respond(404)
    respx.get(f"{BASE}/postos", params={"cidade": "Nada"}).respond(404)
    assert await b.cota_pessoa("x", "2026-11") is None
    assert await b.regra_abastecimento_vigente("x") is None
    assert await b.postos(produto="etanol", cidade="Nada") == []
    await b.aclose()


@respx.mock
async def test_gravacoes_no_formato_da_api():
    rotas = {
        "atendimentos": respx.post(f"{BASE}/atendimentos").respond(201, json=API["atendimento"]),
        "km": respx.post(f"{BASE}/km-registros").respond(201, json=API["registro_km"]),
        "chamados": respx.post(f"{BASE}/chamados").respond(201, json=API["chamado"]),
        "comprovantes": respx.post(f"{BASE}/abastecimentos/comprovantes").respond(
            201, json=API["comprovante"]
        ),
        "checklists": respx.post(f"{BASE}/checklists").respond(201, json=API["checklist"]),
        "utilizacoes": respx.post(f"{BASE}/utilizacoes").respond(201, json=API["utilizacao"]),
    }
    patch = respx.patch(f"{BASE}/atendimentos/{API['atendimento']['id']}").respond(
        json={**API["atendimento"], "situacao": "encaminhado", "prioridade": "alta"}
    )
    b = HttpBackend(BASE, token="token-de-servico")

    os_ = await b.abrir_atendimento(NovoAtendimento(pessoa_id=P, veiculo_id=V, id_mensagem="w1"))
    assert os_.codigo == "OS-20261128-0001"
    at = await b.atualizar_atendimento(
        os_.id, AtualizacaoAtendimento(situacao="encaminhado", prioridade="alta")
    )
    assert at.situacao == "encaminhado" and at.prioridade == "alta"
    assert json.loads(patch.calls.last.request.content) == {
        "prioridade": "alta",
        "situacao": "encaminhado",
    }

    km = await b.registrar_km(
        NovoRegistroKm(veiculo_id=V, condutor_id=P, km=18300, id_mensagem="wamid.3")
    )
    assert km.fonte == "foto" and km.foto is None
    ch = await b.abrir_chamado(
        NovoChamado(
            veiculo_id=V,
            aberto_por=P,
            categoria="pneus",
            descricao="pneu furado",
            foto=FOTO,
            id_mensagem="wamid.2",
        )
    )
    assert ch.tem_foto
    corpo = json.loads(rotas["chamados"].calls.last.request.content)
    assert corpo["origem"] == "whatsapp" and corpo["foto"]["sha256"] == FOTO.sha256
    co = await b.registrar_comprovante(
        NovoComprovante(veiculo_id=V, condutor_id=P, observacao="nota", id_mensagem="wamid.4")
    )
    assert co.valor == 250.5
    ck = await b.registrar_checklist(
        NovoChecklist(veiculo_id=V, condutor_id=P, id_mensagem="wamid.6")
    )
    assert ck.km == 17890
    ut = await b.registrar_utilizacao(
        NovaUtilizacao(
            veiculo_id=V,
            condutor_id=P,
            tipo="saida",
            km=18300,
            combustivel="C",
            itinerario="Sinop → Cláudia",
            finalidade="entrega de peça",
            id_mensagem="wamid.5",
        )
    )
    assert ut.tipo == "saida"

    for nome, rota in rotas.items():
        pedido = rota.calls.last.request
        assert pedido.headers["Authorization"] == "Bearer token-de-servico", nome
        corpo = json.loads(pedido.content)
        # a API exige id_mensagem igual à Idempotency-Key
        assert pedido.headers["Idempotency-Key"] == corpo["id_mensagem"], nome
    await b.aclose()


def test_criar_backend_api_com_token():
    b = criar_backend(Settings(backend_modo="api", backend_url=BASE, backend_token="tk"))
    assert isinstance(b, HttpBackend)
    assert b._client.headers["Authorization"] == "Bearer tk"
    sem_token = criar_backend(Settings(backend_modo="http", backend_url=BASE, backend_token=""))
    assert "Authorization" not in sem_token._client.headers


@respx.mock
async def test_checklist_semanal_c2_no_formato_da_api():
    semana = respx.get(
        f"{BASE}/checklists/semana", params={"filial_id": "f1", "departamento": "d1"}
    ).respond(json=API["checklists_semana"])
    ck_id = API["checklist_aprovado"]["id"]
    aprovar = respx.post(f"{BASE}/checklists/{ck_id}/aprovar").respond(
        json=API["checklist_aprovado"]
    )
    respx.post(f"{BASE}/checklists/outro/aprovar").respond(
        409, json={"message": "Checklist não está em aprovação."}
    )
    b = HttpBackend(BASE, token="token-de-servico")

    polo, uno = await b.checklists_semana(filial_id="f1", departamento="d1")
    assert semana.called
    assert polo.status == "em_aprovacao" and polo.aprovacao_ate.isoformat().startswith(
        "2026-11-28T16:05"
    )
    assert polo.usuarios[0].nome == "Thiago Vallim" and polo.checklist_id == ck_id
    assert uno.status == "bloqueado" and uno.checklist_id is None
    assert uno.fotos_refazer == ["traseira", "painel"]

    feito = await b.aprovar_checklist(
        ck_id, AprovacaoChecklist(pessoa_id=P, origem="whatsapp", id_mensagem="wamid.9:0")
    )
    assert feito.prazo_situacao == "aprovado_gestor" and feito.placa == "RQP3E45"
    pedido = aprovar.calls.last.request
    assert json.loads(pedido.content) == {
        "pessoa_id": P,
        "origem": "whatsapp",
        "id_mensagem": "wamid.9:0",
    }
    assert pedido.headers["Idempotency-Key"] == "wamid.9:0"
    with pytest.raises(JaAprovado):
        await b.aprovar_checklist("outro", AprovacaoChecklist(pessoa_id=P, id_mensagem="wamid.9:1"))
    await b.aclose()


@respx.mock
async def test_gastos_c3_soma_por_categoria_e_404_vira_none():
    rota = respx.get(
        f"{BASE}/indicadores/gastos",
        params={"de": "2026-11", "ate": "2026-11", "filial_id": "f1", "agrupar": "categoria"},
    ).respond(json=API["gastos"])
    b = HttpBackend(BASE)
    gastos = {g.categoria: g.valor for g in await b.gastos_mes(mes="2026-11", filial_id="f1")}
    assert gastos == {"combustivel": 1600.0, "manutencao": 830.0, "locacao": 6300.0}
    assert rota.called
    respx.get(f"{BASE}/indicadores/gastos").respond(404)
    assert await b.gastos_mes(mes="2026-11", filial_id=None) is None
    await b.aclose()
