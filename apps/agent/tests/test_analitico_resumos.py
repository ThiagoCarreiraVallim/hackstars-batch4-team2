"""Resumos agendados (#104): pergunta fixa, comandos do WhatsApp e o grafo com ferramentas
falsas."""

from datetime import date

import httpx
import pytest
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from agent.analitico.api import ResultadoMcp
from agent.analitico.assinaturas import (
    FERRAMENTA,
    MSG_FALHA,
    MSG_INDISPONIVEL,
    MSG_NENHUM_ATIVO,
    ComandoResumo,
    comando_resumo,
    gerenciar,
)
from agent.analitico.atendimento import MARCA_RESUMO, PedidoResumo
from agent.analitico.resumos import RODAPE, Intervalo, cabecalho, mensagem, pergunta
from agent.analitico.whatsapp import CanalWhatsApp
from agent.backend.modelos import IdentidadeAgente
from tests.apoio_agente import chamar, modelo
from tests.apoio_agente import mensagem as msg_whatsapp
from tests.apoio_analitico import (
    CATALOGO,
    DIRETORIA,
    ApiFalsa,
    DelegadorFalso,
    EvolutionFalsa,
    ferramenta,
    responder,
)

ANA = IdentidadeAgente(
    tipo="usuario", usuario_id="u-ana", papeis=["gestor_filial"], consentimento=True
)
SEMANA = Intervalo(de=date(2026, 11, 16), ate=date(2026, 11, 22))
ANTERIOR = Intervalo(de=date(2026, 11, 9), ate=date(2026, 11, 15))
OUTUBRO = Intervalo(de=date(2026, 10, 1), ate=date(2026, 10, 31))
SEMANAL = PedidoResumo(
    id_evento="resumo:semanal_filial:u-ana:2026-11-23",
    tipo="semanal_filial",
    periodo=SEMANA,
    anterior=ANTERIOR,
)

GASTO_SEMANA = {
    "kind": "comparison",
    "title": "Gasto da semana",
    "unit": "centavos",
    "items": [
        {"label": "Semana atual", "value": 1250000},
        {"label": "Semana anterior", "value": 1100000},
    ],
}
BLOQUEIOS = {"kind": "metric", "title": "Bloqueios", "value": 3, "unit": "unidades"}


def assinaturas(*ativos: str, tipos=("semanal_filial", "diario_bloqueios")) -> dict:
    titulos = {
        "semanal_filial": ("Resumo semanal da filial", "Toda segunda às 08:00"),
        "mensal_diretoria": ("Fechamento mensal da diretoria", "Todo dia 1 às 08:00"),
        "diario_bloqueios": ("Bloqueios do dia", "Todo dia às 07:00"),
    }
    return {
        "whatsapp": {"telefone": True, "consentimento": True},
        "assinaturas": [
            {
                "tipo": t,
                "titulo": titulos[t][0],
                "descricao": "x",
                "ativo": t in ativos,
                "horario": "08:00",
                "dia": 1,
                "agenda": titulos[t][1],
                "disponivel": True,
                "ultimo_envio_em": None,
            }
            for t in tipos
        ],
    }


def erro_http(status: int) -> httpx.HTTPStatusError:
    req = httpx.Request("PUT", "/agente/assinaturas")
    return httpx.HTTPStatusError(
        str(status), request=req, response=httpx.Response(status, request=req)
    )


# --- pergunta fixa e mensagem ------------------------------------------------------------


def test_pergunta_semanal_com_as_datas_e_os_cinco_itens():
    texto = pergunta("semanal_filial", SEMANA, ANTERIOR)
    assert "de 16/11/2026 a 22/11/2026" in texto
    assert "semana anterior (09/11/2026 a 15/11/2026)" in texto
    for parte in ("gasto total", "bloqueios", "checklists em dia", "chamados atrasados", "três"):
        assert parte in texto
    assert "semana anterior;" in pergunta("semanal_filial", SEMANA, None)


def test_pergunta_mensal_pede_o_pdf_so_com_a_ferramenta():
    texto = pergunta("mensal_diretoria", OUTUBRO, None)
    assert "fechamento de outubro de 2026 (01/10/2026 a 31/10/2026)" in texto
    for parte in ("por empresa", "economia possível", "nota da frota", "ranking das filiais"):
        assert parte in texto
    assert "PDF" not in texto
    assert "gerar_relatorio, formato pdf" in pergunta(
        "mensal_diretoria", OUTUBRO, None, com_pdf=True
    )


def test_pergunta_diaria_e_cabecalhos():
    ontem = Intervalo(de=date(2026, 11, 27), ate=date(2026, 11, 27))
    assert "em 27/11/2026" in pergunta("diario_bloqueios", ontem, None)
    assert cabecalho("diario_bloqueios", ontem) == "*Bloqueios do dia* · 27/11"
    assert cabecalho("semanal_filial", SEMANA) == "*Resumo semanal da filial* · 16/11 a 22/11"
    assert cabecalho("mensal_diretoria", OUTUBRO) == (
        "*Fechamento mensal da diretoria* · outubro de 2026"
    )
    assert mensagem("semanal_filial", SEMANA, " corpo ").endswith(f"corpo\n\n{RODAPE}")


# --- comandos no WhatsApp ----------------------------------------------------------------


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [
        ("assinar resumo semanal", ComandoResumo("assinar", "semanal_filial")),
        ("Quero o resumo mensal!", ComandoResumo("assinar", "mensal_diretoria")),
        ("ativar resumo diário", ComandoResumo("assinar", "diario_bloqueios")),
        ("assinar resumo de bloqueios", ComandoResumo("assinar", "diario_bloqueios")),
        ("parar resumos", ComandoResumo("parar")),
        ("Cancelar os resumos.", ComandoResumo("parar")),
        ("parar resumo semanal", ComandoResumo("parar", "semanal_filial")),
        ("meus resumos", ComandoResumo("listar")),
        ("quanto gastamos de diesel?", None),
        ("resumo da semana", None),  # sem verbo é pergunta para o grafo
        ("sair", None),
    ],
)
def test_comando_resumo(texto, esperado):
    assert comando_resumo(texto) == esperado


async def test_assinar_pelo_whatsapp_chama_o_put_e_confirma_a_agenda():
    api = ApiFalsa()
    api.rotas["/agente/assinaturas"] = assinaturas()
    api.ao_put = lambda caminho, corpo: assinaturas("semanal_filial")
    texto = await gerenciar(api, ComandoResumo("assinar", "semanal_filial"))
    assert api.puts == [
        ("/agente/assinaturas", {"itens": [{"tipo": "semanal_filial", "ativo": True}]})
    ]
    assert texto == (
        "Pronto, você vai receber o *resumo semanal da filial*: toda segunda às 08:00.\n"
        "Para parar, envie *parar resumos*."
    )


async def test_parar_resumos_desliga_so_os_ativos():
    api = ApiFalsa()
    api.rotas["/agente/assinaturas"] = assinaturas("semanal_filial")
    texto = await gerenciar(api, ComandoResumo("parar"))
    assert api.puts == [
        ("/agente/assinaturas", {"itens": [{"tipo": "semanal_filial", "ativo": False}]})
    ]
    assert texto.startswith("Pronto, parei: resumo semanal da filial.")
    assert "*assinar resumo semanal ou diário*" in texto

    api = ApiFalsa()
    api.rotas["/agente/assinaturas"] = assinaturas()
    assert await gerenciar(api, ComandoResumo("parar")) == MSG_NENHUM_ATIVO
    assert api.puts == []


async def test_meus_resumos_lista_o_estado():
    api = ApiFalsa()
    api.rotas["/agente/assinaturas"] = assinaturas("diario_bloqueios")
    texto = await gerenciar(api, ComandoResumo("listar"))
    assert "• Resumo semanal da filial: desligado" in texto
    assert "• Bloqueios do dia: ativo, todo dia às 07:00" in texto
    assert texto.endswith("Para parar, envie *parar resumos*.")
    api.rotas["/agente/assinaturas"] = assinaturas()
    assert (await gerenciar(api, ComandoResumo("listar"))).endswith(
        "*assinar resumo semanal ou diário*."
    )
    api.rotas["/agente/assinaturas"] = assinaturas(tipos=())
    assert "não tem resumos" in await gerenciar(api, ComandoResumo("listar"))


async def test_erros_da_api_viram_texto_curto():
    api = ApiFalsa()
    api.rotas["/agente/assinaturas"] = assinaturas()

    def recusa(caminho, corpo):
        raise erro_http(403)

    api.ao_put = recusa
    assert await gerenciar(api, ComandoResumo("assinar", "mensal_diretoria")) == MSG_INDISPONIVEL

    def quebra(caminho, corpo):
        raise erro_http(500)

    api.ao_put = quebra
    assert await gerenciar(api, ComandoResumo("assinar", "semanal_filial")) == MSG_FALHA
    api.ao_put = lambda c, b: {"fora": "do contrato"}
    assert await gerenciar(api, ComandoResumo("assinar", "semanal_filial")) == MSG_FALHA
    api.ao_put = lambda c, b: assinaturas(tipos=("diario_bloqueios",))
    assert await gerenciar(api, ComandoResumo("assinar", "semanal_filial")) == MSG_FALHA
    api.ao_put = lambda c, b: assinaturas()  # continuou desligado
    assert await gerenciar(api, ComandoResumo("assinar", "semanal_filial")) == MSG_FALHA
    api.rotas["/agente/assinaturas"] = httpx.ConnectError("fora")
    assert await gerenciar(api, ComandoResumo("listar")) == MSG_FALHA


async def test_comando_no_responder_nao_chama_o_modelo():
    m = modelo()
    api = ApiFalsa()
    api.rotas["/agente/assinaturas"] = assinaturas()
    api.ao_put = lambda c, b: assinaturas("semanal_filial")
    r, _ = responder(m, api)
    resposta = await r(ANA, msg_whatsapp("5566", "Assinar resumo semanal", "q1"))
    assert resposta.ferramentas == [FERRAMENTA]
    assert "toda segunda às 08:00" in resposta.texto
    assert m.recebidas == [] and api.fechada == 1


async def test_comando_com_confirmacao_pendente_segue_para_o_portao():
    m = modelo(chamar("aprovar_checklists"), "Tudo bem, nada foi aprovado.")
    api = ApiFalsa(semana=[{"placa": "RQX1A23", "status": "em_aprovacao", "checklist_id": "c"}])
    r, _ = responder(m, api)
    await r(ANA, msg_whatsapp("5566", "aprova tudo", "q1"))
    resposta = await r(ANA, msg_whatsapp("5566", "parar resumos", "q2"))
    assert api.puts == []
    assert resposta.texto != MSG_NENHUM_ATIVO


# --- conteúdo gerado pelo grafo (ferramentas falsas) -------------------------------------


async def test_resumo_semanal_pelo_grafo_com_ferramentas_falsas():
    m = modelo(
        AIMessage(
            content="",
            tool_calls=[
                {"name": "gastos_por_periodo", "args": {"de": "2026-11-16"}, "id": "g"},
                {"name": "opcoes_filtro", "args": {}, "id": "b"},
            ],
        ),
        "Na semana de 16 a 22/11 o gasto foi R$ 12.500,00, contra R$ 11.000,00 na anterior. "
        "Foram 3 bloqueios.",
    )
    api = ApiFalsa(
        {
            "gastos_por_periodo": [ResultadoMcp(texto="Gasto da semana.", artefato=GASTO_SEMANA)],
            "opcoes_filtro": [ResultadoMcp(texto="3 bloqueios.", artefato=BLOQUEIOS)],
        }
    )
    r, tokens = responder(m, api)
    resposta = await r.resumir("u-ana", SEMANAL)

    assert resposta is not None
    assert tokens == ["token-delegado-secreto-123"]
    assert [n for n, _ in api.chamadas] == ["gastos_por_periodo", "opcoes_filtro"]
    assert resposta.ferramentas == ["gastos_por_periodo", "opcoes_filtro"]
    assert resposta.texto.startswith("*Resumo semanal da filial* · 16/11 a 22/11\n\n")
    assert "R$ 12.500,00" in resposta.texto
    assert "*Gasto da semana*" in resposta.texto  # o cartão do artefato vai junto
    assert resposta.texto.endswith(RODAPE)
    # a pergunta fixa foi ao modelo com as datas
    humana = next(x for x in m.recebidas[0] if isinstance(x, HumanMessage))
    assert "de 16/11/2026 a 22/11/2026" in humana.content
    # thread do envio apagada; o resumo ficou na conversa da pessoa
    envio = await r.grafo.aget_state(
        {"configurable": {"thread_id": f"analitico:resumo:{SEMANAL.id_evento}"}}
    )
    assert not envio.values
    conversa = await r.grafo.aget_state(r.config("u-ana"))
    textos = [x.content for x in conversa.values["messages"]]
    assert textos == [MARCA_RESUMO, resposta.texto]
    assert api.fechada == 1


async def test_resumo_com_validacao_reprovada_refaz_uma_vez_e_envia():
    # o `validar` do chat web (#105) publica o evento `validation`; fora do stream é no-op
    m = modelo("O gasto da semana foi R$ 99.999,00.", "O gasto da semana foi R$ 88.888,00.")
    r, _ = responder(m, ApiFalsa())
    resposta = await r.resumir("u-ana", SEMANAL)

    assert resposta is not None
    assert len(m.recebidas) == 2  # uma volta de correção, depois segue mesmo sem bater
    assert "R$ 88.888,00" in resposta.texto
    assert "R$ 99.999,00" not in resposta.texto  # a reprovada saiu do histórico
    conversa = await r.grafo.aget_state(r.config("u-ana"))
    assert [x.content for x in conversa.values["messages"]] == [MARCA_RESUMO, resposta.texto]


async def test_resumo_sem_escritas_e_pdf_no_mensal_com_a_ferramenta():
    m = modelo(chamar("aprovar_checklists"), "Fechamento: sem dados de outubro.")
    api = ApiFalsa(catalogo=[*CATALOGO, ferramenta("gerar_relatorio")])
    r, _ = responder(m, api, perfil=DIRETORIA)
    pedido = PedidoResumo(
        id_evento="resumo:mensal_diretoria:u-diretoria:2026-11-01",
        tipo="mensal_diretoria",
        periodo=OUTUBRO,
    )
    resposta = await r.resumir("u-diretoria", pedido)
    assert resposta is not None and api.posts == []
    tool = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert "não existe" in tool.content  # escrita fora do catálogo do resumo
    humana = next(x for x in m.recebidas[0] if isinstance(x, HumanMessage))
    assert "gerar_relatorio, formato pdf" in humana.content


PDF_OUTUBRO = {
    "kind": "file",
    "title": "Relatório de gastos (PDF)",
    "subtitle": "Toda a frota",
    "period": {"from": "2026-10", "to": "2026-10"},
    "url": "https://bucket.s3.test/relatorios/u-diretoria/3.pdf?X-Amz-Signature=ghi",
    "name": "relatorio-gastos-2026-10.pdf",
    "mimetype": "application/pdf",
}


def _mensal(telefone: str | None) -> PedidoResumo:
    return PedidoResumo(
        id_evento="resumo:mensal_diretoria:u-diretoria:2026-11-01",
        tipo="mensal_diretoria",
        periodo=OUTUBRO,
        telefone=telefone,
    )


async def test_resumo_mensal_manda_o_pdf_como_documento_e_sem_link_no_texto():
    def roteiro():
        return modelo(
            chamar("gerar_relatorio", {"tipo": "gastos", "formato": "pdf"}),
            "Fechamento de outubro pronto, com o PDF do mês.",
        )

    def api():
        return ApiFalsa(
            {"gerar_relatorio": [ResultadoMcp(texto="PDF pronto.", artefato=PDF_OUTUBRO)]},
            catalogo=[*CATALOGO, ferramenta("gerar_relatorio")],
        )

    evo = EvolutionFalsa()
    r, _ = responder(roteiro(), api(), perfil=DIRETORIA, canal=CanalWhatsApp(enviador=evo))
    resposta = await r.resumir("u-diretoria", _mensal("5566999990009"))
    assert resposta is not None and resposta.ferramentas == ["gerar_relatorio"]
    assert [(x["numero"], x["mediatype"]) for x in evo.midias] == [("5566999990009", "document")]
    assert evo.midias[0]["media"] == PDF_OUTUBRO["url"]
    assert "https://" not in resposta.texto and "com o PDF do mês" in resposta.texto

    # Evolution fora ou pedido sem telefone: o link vai no fim do texto
    fora = EvolutionFalsa(falhar=True)
    r, _ = responder(roteiro(), api(), perfil=DIRETORIA, canal=CanalWhatsApp(enviador=fora))
    resposta = await r.resumir("u-diretoria", _mensal("5566999990009"))
    assert resposta is not None and PDF_OUTUBRO["url"] in resposta.texto
    evo = EvolutionFalsa()
    r, _ = responder(roteiro(), api(), perfil=DIRETORIA, canal=CanalWhatsApp(enviador=evo))
    resposta = await r.resumir("u-diretoria", _mensal(None))
    assert resposta is not None and PDF_OUTUBRO["url"] in resposta.texto and evo.midias == []


async def test_resumo_vazio_nao_manda_o_pdf_sozinho():
    class CanalVazio:
        nome = "whatsapp"
        limite = 1500

        def renderizar_resposta(self, texto, artefatos, *, parcial=False):
            return " "

    evo = EvolutionFalsa()
    r, _ = responder(
        modelo(chamar("gerar_relatorio", {"tipo": "gastos", "formato": "pdf"}), "ok"),
        ApiFalsa(
            {"gerar_relatorio": [ResultadoMcp(texto="PDF pronto.", artefato=PDF_OUTUBRO)]},
            catalogo=[*CATALOGO, ferramenta("gerar_relatorio")],
        ),
        perfil=DIRETORIA,
        canal=CanalWhatsApp(enviador=evo),
        canal_resumo=CanalVazio(),
    )
    assert await r.resumir("u-diretoria", _mensal("5566999990009")) is None
    assert evo.midias == []


async def test_resumo_nao_entra_na_conversa_com_confirmacao_pendente():
    m = modelo(chamar("aprovar_checklists"), "Bloqueios de ontem: nenhum.")
    api = ApiFalsa(semana=[{"placa": "RQX1A23", "status": "em_aprovacao", "checklist_id": "c"}])
    r, _ = responder(m, api)
    await r(ANA, msg_whatsapp("5566", "aprova tudo", "q1"))
    ontem = Intervalo(de=date(2026, 11, 27), ate=date(2026, 11, 27))
    pedido = PedidoResumo(
        id_evento="resumo:diario_bloqueios:u-ana:2026-11-28", tipo="diario_bloqueios", periodo=ontem
    )
    resposta = await r.resumir("u-ana", pedido)
    assert resposta is not None and resposta.texto.startswith("*Bloqueios do dia* · 27/11")
    assert await r.aguardando(ANA)  # a confirmação continua esperando o sim/não


async def test_resumo_falha_devolve_none():
    r, _ = responder(modelo(), ApiFalsa())
    r.delegador = DelegadorFalso(falhar=True)
    assert await r.resumir("u-ana", SEMANAL) is None

    class ApiQuebrada(ApiFalsa):
        async def listar_ferramentas(self):
            raise RuntimeError("mcp fora")

    r, _ = responder(modelo(), ApiQuebrada())
    assert await r.resumir("u-ana", SEMANAL) is None

    # o modelo não escreveu nada: o fechar põe o aviso, que vira o corpo
    r, _ = responder(modelo(""), ApiFalsa())
    resposta = await r.resumir("u-ana", SEMANAL)
    assert resposta is not None and "não consegui montar" in resposta.texto


async def test_resumo_vazio_do_canal_e_thread_que_nao_apaga():
    class CanalVazio:
        nome = "whatsapp"
        limite = 900

        def renderizar_resposta(self, texto, artefatos, *, parcial=False):
            return " "

    r, _ = responder(modelo("ok"), ApiFalsa(), canal_resumo=CanalVazio())
    assert await r.resumir("u-ana", SEMANAL) is None

    class Checkpointer:
        async def adelete_thread(self, thread):
            raise RuntimeError("banco fora")

    r, _ = responder(modelo("Tudo certo."), ApiFalsa())
    r.grafo.checkpointer, original = Checkpointer(), r.grafo.checkpointer
    try:
        await r._apagar_thread("x")  # não levanta
    finally:
        r.grafo.checkpointer = original


async def test_resumo_lembrar_falha_nao_impede_o_envio(monkeypatch):
    r, _ = responder(modelo("Tudo certo na semana."), ApiFalsa())

    async def quebra(*a, **k):
        raise RuntimeError("checkpoint fora")

    monkeypatch.setattr(r.grafo, "aupdate_state", quebra)
    resposta = await r.resumir("u-ana", SEMANAL)
    assert resposta is not None and "Tudo certo" in resposta.texto
