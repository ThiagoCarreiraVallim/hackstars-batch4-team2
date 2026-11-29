"""Token delegado, `/mcp` (JSON-RPC) e REST com o token de quem pergunta (respx, sem rede)."""

import json

import httpx
import pytest
import respx

from agent.analitico import criar_responder, disponivel
from agent.analitico.api import ApiDelegadaHttp, DelegadorHttp, ErroApi, ferramenta_de
from agent.analitico.escrita import APROVAR_CHECKLISTS, descrever_aprovacao, executar_aprovacao
from agent.analitico.politica import montar_catalogo, nomes_por_tipo
from agent.config import Settings
from tests.apoio_analitico import DIRETORIA, GESTORA, ApiFalsa

BASE = "http://api.test"
TOKEN_RESPOSTA = {
    "token": "jwt.delegado.abc",
    "tipo": "Bearer",
    "expira_em": "2026-11-28T16:15:00Z",
    "expira_em_segundos": 900,
    "usuario": {
        "id": "u-ana",
        "nome": "Ana",
        "papel": "gestor_filial",
        "filial_id": "f-sinop",
        "departamento_ids": ["d1"],
    },
}
TOOLS = [
    {
        "name": "gastos_por_periodo",
        "title": "Gastos por período",
        "description": "Gasto por categoria.",
        "inputSchema": {"type": "object", "properties": {"de": {"type": "string"}}},
        "annotations": {"readOnlyHint": True},
        "_meta": {"frota/artefato": "metric"},
    },
    {"name": "escreve", "annotations": {"readOnlyHint": "true"}},
    {"title": "sem nome"},
    "lixo",
]


@respx.mock
async def test_delegador_emite_guarda_e_renova():
    rota = respx.post(f"{BASE}/auth/token-delegado").mock(
        return_value=httpx.Response(200, json=TOKEN_RESPOSTA)
    )
    agora = [0.0]
    d = DelegadorHttp(BASE, "servico", relogio=lambda: agora[0])
    primeira = await d.emitir("u-ana")
    assert primeira.token == "jwt.delegado.abc" and primeira.perfil.departamento_ids == ["d1"]
    assert "jwt" not in repr(primeira)  # o token não aparece em log nem em repr
    assert json.loads(rota.calls[0].request.content) == {"usuario_id": "u-ana"}
    assert rota.calls[0].request.headers["authorization"] == "Bearer servico"
    await d.emitir("u-ana")
    assert rota.call_count == 1  # dentro dos 15 min, reaproveita
    agora[0] = 900 - 30  # a menos de 1 min de vencer, pede outro
    await d.emitir("u-ana")
    assert rota.call_count == 2
    await d.aclose()


@respx.mock
async def test_delegador_falha_vira_erro_api():
    respx.post(f"{BASE}/auth/token-delegado").mock(return_value=httpx.Response(403))
    with pytest.raises(ErroApi):
        await DelegadorHttp(BASE, "servico").emitir("u-ana")
    respx.post(f"{BASE}/auth/token-delegado").mock(return_value=httpx.Response(200, json={}))
    with pytest.raises(ErroApi):
        await DelegadorHttp(BASE, "servico").emitir("u-ana")


def mcp(result=None, error=None, status=200):
    corpo = {"jsonrpc": "2.0", "id": 1}
    corpo.update({"error": error} if error else {"result": result})
    return httpx.Response(status, json=corpo)


@respx.mock
async def test_tools_list_so_aceita_leitura_explicita():
    rota = respx.post(f"{BASE}/mcp").mock(return_value=mcp({"tools": TOOLS}))
    async with ApiDelegadaHttp(BASE, "delegado") as api:
        ferramentas = await api.listar_ferramentas()
    pedido = json.loads(rota.calls[0].request.content)
    assert pedido["method"] == "tools/list"
    assert rota.calls[0].request.headers["authorization"] == "Bearer delegado"
    assert [f.nome for f in ferramentas] == ["gastos_por_periodo", "escreve"]
    assert ferramentas[0].somente_leitura and ferramentas[0].artefato == "metric"
    assert not ferramentas[1].somente_leitura  # "true" em texto não vale (falha fechada)
    funcao = ferramentas[0].para_modelo()["function"]
    assert funcao["name"] == "gastos_por_periodo" and funcao["parameters"]["properties"]
    assert ferramenta_de({"name": "x"}).para_modelo()["function"]["parameters"]["type"] == "object"


@respx.mock
async def test_tools_list_fora_do_contrato():
    respx.post(f"{BASE}/mcp").mock(return_value=mcp({"nada": 1}))
    with pytest.raises(ErroApi):
        await ApiDelegadaHttp(BASE, "t").listar_ferramentas()
    respx.post(f"{BASE}/mcp").mock(return_value=httpx.Response(200, json=[1]))
    with pytest.raises(ErroApi):
        await ApiDelegadaHttp(BASE, "t").listar_ferramentas()


@respx.mock
async def test_tools_call_sucesso_erro_e_http():
    api = ApiDelegadaHttp(BASE, "t")
    artefato = {"kind": "metric", "value": 1, "unit": "quantidade"}
    respx.post(f"{BASE}/mcp").mock(
        return_value=mcp(
            {"content": [{"type": "text", "text": "Um."}], "structuredContent": artefato}
        )
    )
    ok = await api.chamar_ferramenta("x", {"a": 1})
    assert ok.texto == "Um." and ok.artefato == artefato and not ok.erro

    respx.post(f"{BASE}/mcp").mock(
        return_value=mcp(
            {"content": [{"type": "text", "text": "[NOT_FOUND] Veículo.\nDica"}], "isError": True}
        )
    )
    nao = await api.chamar_ferramenta("x", {})
    assert nao.erro and nao.categoria == "NOT_FOUND"

    respx.post(f"{BASE}/mcp").mock(
        return_value=mcp({"content": [{"type": "text", "text": "quebrou"}], "isError": True})
    )
    assert (await api.chamar_ferramenta("x", {})).categoria == "INTERNAL"

    respx.post(f"{BASE}/mcp").mock(return_value=mcp(error={"code": -32602, "message": "Fora."}))
    fora = await api.chamar_ferramenta("x", {})
    assert fora.categoria == "INVALID_INPUT" and "Fora." in fora.texto

    respx.post(f"{BASE}/mcp").mock(return_value=mcp({"content": "x"}))
    assert (await api.chamar_ferramenta("x", {})).texto == "(sem texto)"

    for status, categoria in ((403, "UNAUTHORIZED"), (429, "RATE_LIMITED"), (500, "INTERNAL")):
        respx.post(f"{BASE}/mcp").mock(return_value=httpx.Response(status))
        r = await api.chamar_ferramenta("x", {})
        assert r.erro and r.categoria == categoria
    respx.post(f"{BASE}/mcp").mock(side_effect=httpx.ConnectError("fora"))
    assert (await api.chamar_ferramenta("x", {})).categoria == "INTERNAL"
    await api.aclose()


@respx.mock
async def test_rest_com_token_delegado():
    get = respx.get(f"{BASE}/checklists/semana").mock(return_value=httpx.Response(200, json=[]))
    post = respx.post(f"{BASE}/checklists/ck/aprovar").mock(
        return_value=httpx.Response(200, json={"id": "ck"})
    )
    vazio = respx.post(f"{BASE}/vazio").mock(return_value=httpx.Response(204))
    api = ApiDelegadaHttp(BASE, "delegado")
    assert await api.get("/checklists/semana", {"filial_id": None, "x": 1}) == []
    assert str(get.calls[0].request.url) == f"{BASE}/checklists/semana?x=1"
    assert await api.post("/checklists/ck/aprovar", {"origem": "whatsapp"}) == {"id": "ck"}
    assert post.calls[0].request.headers["authorization"] == "Bearer delegado"
    assert await api.post("/vazio", {}) is None and vazio.called
    put = respx.put(f"{BASE}/agente/assinaturas").mock(
        return_value=httpx.Response(200, json={"assinaturas": []})
    )
    corpo = {"itens": [{"tipo": "semanal_filial", "ativo": True}]}
    assert await api.put("/agente/assinaturas", corpo) == {"assinaturas": []}
    assert put.calls[0].request.headers["authorization"] == "Bearer delegado"
    assert json.loads(put.calls[0].request.content) == corpo
    await api.aclose()


def test_catalogo_por_papel():
    ferramentas = [ferramenta_de(t) for t in TOOLS[:2]]
    gestora = montar_catalogo(ferramentas, GESTORA)
    assert nomes_por_tipo(gestora, "leitura") == {"gastos_por_periodo"}
    assert nomes_por_tipo(gestora, "confirmavel") == {
        "aprovar_checklists",
        "fixar_no_painel",
        "criar_dashboard",
    }
    # a diretoria não aprova checklist, mas monta dashboards (#107)
    assert nomes_por_tipo(montar_catalogo(ferramentas, DIRETORIA), "confirmavel") == {
        "fixar_no_painel",
        "criar_dashboard",
    }
    condutor = GESTORA.model_copy(update={"papel": "condutor"})
    assert nomes_por_tipo(montar_catalogo(ferramentas, condutor), "confirmavel") == set()


SEMANA = [
    {
        "veiculo_id": "v1",
        "placa": "RQX1A23",
        "modelo": "Hilux",
        "status": "em_aprovacao",
        "prazo": "2026-11-27T21:00:00Z",
        "checklist_id": "conflito",
    },
    {
        "veiculo_id": "v2",
        "placa": "SBR2C34",
        "modelo": "Strada",
        "status": "bloqueado",
        "prazo": "2026-11-27T21:00:00Z",
    },
]


async def test_aprovacao_casos():
    assert descrever_aprovacao({"placas": ["a", "b"]}).startswith("Aprovar o checklist de A e B")
    assert descrever_aprovacao({"placas": "x"}).startswith("Aprovar todos")
    repetido = await executar_aprovacao(ApiFalsa(semana=SEMANA), {}, "m1")
    assert repetido.texto == "RQX1A23 já tinha sido aprovado."
    fora = await executar_aprovacao(ApiFalsa(semana=SEMANA), {"placas": ["SBR2C34"]}, "m1")
    assert fora.erro and fora.categoria == "NOT_FOUND"
    nada = await executar_aprovacao(ApiFalsa(semana=SEMANA[1:]), {}, "m1")
    assert nada.texto.startswith("Não há checklist")

    class Negada(ApiFalsa):
        async def post(self, caminho, corpo):
            req = httpx.Request("POST", caminho)
            raise httpx.HTTPStatusError(
                "403", request=req, response=httpx.Response(403, request=req)
            )

    negada = await executar_aprovacao(Negada(semana=SEMANA), {}, "m1")
    assert negada.erro and negada.texto == "Sem permissão para aprovar RQX1A23."

    class Quebrada(ApiFalsa):
        async def get(self, caminho, params=None):
            return [{"placa": "sem campos"}]

    quebrada = await executar_aprovacao(Quebrada(), {}, "m1")
    assert quebrada.categoria == "INTERNAL"
    assert APROVAR_CHECKLISTS.para_modelo()["function"]["name"] == "aprovar_checklists"


def test_disponivel_e_fabrica():
    assert not disponivel(Settings(_env_file=None, backend_modo="mock"))
    assert not disponivel(Settings(_env_file=None, backend_modo="api", backend_url=BASE))
    s = Settings(
        _env_file=None,
        backend_modo="api",
        backend_url=BASE,
        backend_token="servico",
        agente_planejador=True,
    )
    assert disponivel(s)
    from langgraph.checkpoint.memory import MemorySaver

    from tests.apoio_agente import modelo

    r = criar_responder(s, modelo(), MemorySaver())
    assert r.planejar and r.canal.nome == "whatsapp" and r.canal.limite == 900
    assert isinstance(r.fabrica_api("t"), ApiDelegadaHttp)
    # relatórios e gráficos saem como anexo pela Evolution (#102)
    from agent.whatsapp.evolution import EvolutionClient

    assert isinstance(r.canal.enviador, EvolutionClient)
