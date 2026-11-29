"""Chamado pelo WhatsApp exige foto: sem imagem não há prévia nem gravação."""

import base64
import hashlib
import json
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from apoio_agente import HOJE, JOAO, chamar, contexto, mensagem, modelo
from langchain_core.messages import ToolMessage
from langgraph.checkpoint.memory import MemorySaver
from pydantic import ValidationError

from agent.backend.mock import MockBackend
from agent.backend.modelos import Foto, NovoChamado
from agent.contrato import Midia
from agent.core import Agente, foto_de, mensagem_humana
from agent.core.contexto import FUSO_MT, AtendimentoAtivo, Sessao, e_imagem
from agent.core.regras import SetorFrota
from agent.core.tools import FOTO_PERDIDA, criar_tools
from agent.whatsapp.processamento import MIDIAS_BAIXAVEIS
from agent.whatsapp.webhook import parse_webhook

FIXTURES = Path(__file__).parent / "fixtures"
CONTATO = "(66) 0000-0000"  # fictício
BRUTO = b"\x89PNGdano-simulado"
IMAGEM_B64 = base64.b64encode(BRUTO).decode()
SHA = hashlib.sha256(BRUTO).hexdigest()
ARGS = {"categoria": "funilaria", "descricao": "Amassado na porta traseira"}


def foto(n: int = 0) -> Foto:
    bruto = f"foto-{n}".encode()
    return Foto(base64=base64.b64encode(bruto).decode(), sha256=hashlib.sha256(bruto).hexdigest())


def do_webhook(nome: str) -> Midia:
    payload = json.loads((FIXTURES / f"{nome}.json").read_text(encoding="utf-8"))
    [ev] = parse_webhook(payload)
    assert ev.msg.midia is not None
    return ev.msg.midia


@pytest.fixture
def backend():
    return MockBackend()


def tools_de(backend, contato: str = CONTATO):
    return {t.name: t for t in criar_tools(backend, setor=SetorFrota(contato=contato))}


@pytest.fixture
def tools(backend):
    return tools_de(backend)


async def rodar(tools, nome, ctx, **args):
    return await tools[nome].ainvoke(args, config={"configurable": {"contexto": ctx}})


def capturar_chamados(backend: MockBackend) -> list[NovoChamado]:
    enviados: list[NovoChamado] = []
    original = backend.abrir_chamado

    async def abrir(novo: NovoChamado):
        enviados.append(novo)
        return await original(novo)

    backend.abrir_chamado = abrir  # type: ignore[method-assign]
    return enviados


def resposta_da_tool(m) -> str:
    """Resposta da tool mais recente que o modelo recebeu."""
    return next(x for x in reversed(m.recebidas[-1]) if isinstance(x, ToolMessage)).content


# ---------- regra na tool ----------


async def test_sem_foto_pede_a_foto_e_nao_monta_previa(tools, backend):
    sessao = Sessao()
    r = await rodar(tools, "abrir_chamado", await contexto(backend, JOAO, "m1", sessao), **ARGS)
    assert "NÃO PREPARADO" in r and "foto do dano" in r and "Não peça mais nada" in r
    assert "PRÉVIA" not in r and sessao.pendente is None
    assert CONTATO not in r  # o contato só sai quando a pessoa recusa e há risco
    outra = await rodar(
        tools,
        "abrir_chamado",
        await contexto(backend, JOAO, "m2", sessao),
        categoria="eletrica",
        descricao="luz da injeção acesa",
    )
    assert "painel com a luz acesa" in outra
    sem_categoria = await rodar(
        tools,
        "abrir_chamado",
        await contexto(backend, JOAO, "m3", sessao),
        categoria="outro",
        descricao="barulho estranho",
    )
    assert "do problema" in sem_categoria
    assert sessao.pendente is None and backend.chamados_[-1].id == "ch-3"


async def test_placa_errada_vem_antes_da_foto(tools, backend):
    r = await rodar(tools, "abrir_chamado", await contexto(backend, JOAO), placa="SBR2C34", **ARGS)
    assert "Não encontrei" in r


async def test_com_imagem_monta_previa_e_grava_com_a_foto(tools, backend):
    enviados = capturar_chamados(backend)
    sessao = Sessao()
    sessao.guardar_foto(foto(1))
    sessao.guardar_foto(foto(2))  # a mais recente é a que vale
    r = await rodar(tools, "abrir_chamado", await contexto(backend, JOAO, "m1", sessao), **ARGS)
    assert "PRÉVIA" in r and "com foto" in r
    # no estado (checkpoint) vai só o hash, não a imagem
    assert sessao.pendente.dados["foto_sha256"] == foto(2).sha256
    assert "foto" not in sessao.pendente.dados
    r2 = await rodar(tools, "confirmar_registro", await contexto(backend, JOAO, "m2", sessao))
    assert "Chamado aberto" in r2
    assert enviados[0].foto == foto(2) and enviados[0].origem == "whatsapp"
    assert backend.chamados_[-1].tem_foto and sessao.pendente is None


async def test_foto_perdida_antes_do_confirmar_pede_de_novo(tools, backend):
    sessao = Sessao()
    sessao.guardar_foto(foto(1))
    await rodar(tools, "abrir_chamado", await contexto(backend, JOAO, "m1", sessao), **ARGS)
    reiniciou = Sessao(pendente=sessao.pendente)  # pendente veio do checkpoint, a foto não
    r = await rodar(tools, "confirmar_registro", await contexto(backend, JOAO, "m2", reiniciou))
    assert r == FOTO_PERDIDA
    assert reiniciou.pendente is None and len(backend.chamados_) == 3


async def test_previa_antiga_com_foto_inteira_ainda_grava(tools, backend):
    sessao = Sessao()
    sessao.guardar_foto(foto(1))
    await rodar(tools, "abrir_chamado", await contexto(backend, JOAO, "m1", sessao), **ARGS)
    dados = dict(sessao.pendente.dados)
    dados["foto"] = foto(1).model_dump()
    del dados["foto_sha256"]
    antiga = Sessao(pendente=sessao.pendente)
    antiga.pendente.dados = dados
    r = await rodar(tools, "confirmar_registro", await contexto(backend, JOAO, "m2", antiga))
    assert "Chamado aberto" in r and backend.chamados_[-1].tem_foto
    # prévia antiga sem foto nenhuma: pede a foto
    sem = Sessao(pendente=sessao.pendente)
    sem.pendente.dados = {k: v for k, v in dados.items() if k != "foto"}
    r = await rodar(tools, "confirmar_registro", await contexto(backend, JOAO, "m3", sem))
    assert r == FOTO_PERDIDA


@pytest.mark.parametrize(
    ("midia", "rotulo"),
    [
        (Midia(tipo="figurinha", mimetype="image/webp", base64=IMAGEM_B64), "figurinha"),
        (Midia(tipo="audio", mimetype="audio/ogg", base64=IMAGEM_B64), "áudio"),
        (Midia(tipo="video", mimetype="video/mp4", base64=IMAGEM_B64), "vídeo"),
        (Midia(tipo="localizacao", latitude=-11.8, longitude=-55.5), "localização"),
        (Midia(tipo="documento", mimetype="application/pdf", base64=IMAGEM_B64), "documento"),
    ],
)
async def test_midia_que_nao_vale_como_foto(tools, backend, midia, rotulo):
    assert not e_imagem(midia) and foto_de(midia) is None
    sessao = Sessao()
    ctx = await contexto(backend, JOAO, "m1", sessao)
    ctx.midia = midia
    r = await rodar(tools, "abrir_chamado", ctx, **ARGS)
    assert "NÃO PREPARADO" in r and rotulo in r and "não vale como foto" in r
    assert sessao.pendente is None


async def test_imagem_que_nao_baixou(tools, backend):
    ctx = await contexto(backend, JOAO, "m1", Sessao())
    ctx.midia = Midia(tipo="imagem", mimetype="image/jpeg")
    r = await rodar(tools, "abrir_chamado", ctx, **ARGS)
    assert "não chegou" in r and "mandar de novo" in r


async def test_chamado_de_item_do_checklist_pede_foto_nova(tools, backend):
    sessao = Sessao()
    for n in range(5):
        sessao.guardar_foto(foto(n))
    ctx = await contexto(backend, JOAO, "k1", sessao)
    await rodar(tools, "registrar_checklist", ctx, itens_com_problema=["farol esquerdo"])
    r = await rodar(tools, "confirmar_registro", await contexto(backend, JOAO, "k2", sessao))
    assert "exige uma foto do item com problema" in r and sessao.ultima_foto is None
    r = await rodar(
        tools,
        "abrir_chamado",
        await contexto(backend, JOAO, "k3", sessao),
        categoria="eletrica",
        descricao="farol esquerdo queimado",
    )
    assert "NÃO PREPARADO" in r


# ---------- recusa de foto ----------


async def test_recusa_com_risco_passa_o_contato_do_setor(tools, backend):
    sessao = Sessao()
    ctx = await contexto(backend, JOAO, "m1", sessao)
    r = await rodar(tools, "abrir_chamado", ctx, sem_foto=True, urgente=True, **ARGS)
    assert "NÃO ABERTO" in r and "assim que ela mandar a foto" in r
    assert CONTATO in r and "seg a sex, 07:00 às 11:30 e 13:00 às 17:00" in r
    assert sessao.pendente is None and len(backend.chamados_) == 3
    # prioridade crítica também conta como risco
    critica = await rodar(tools, "abrir_chamado", ctx, sem_foto=True, prioridade="critica", **ARGS)
    assert CONTATO in critica


async def test_recusa_sem_risco_nao_passa_contato(tools, backend):
    ctx = await contexto(backend, JOAO, "m1", Sessao())
    r = await rodar(tools, "abrir_chamado", ctx, sem_foto=True, **ARGS)
    assert "NÃO ABERTO" in r and CONTATO not in r and "Não insista" in r


async def test_recusa_com_risco_sem_contato_configurado_encaminha(backend):
    tools = tools_de(backend, contato="")
    ctx = await contexto(backend, JOAO, "m1", Sessao())
    r = await rodar(tools, "abrir_chamado", ctx, sem_foto=True, urgente=True, **ARGS)
    assert "encaminhar_setor_frota" in r and "urgente=true" in r


async def test_recusa_mas_a_foto_ja_estava_na_conversa_monta_previa(tools, backend):
    sessao = Sessao(ultima_foto=foto(1))
    ctx = await contexto(backend, JOAO, "m1", sessao)
    r = await rodar(tools, "abrir_chamado", ctx, sem_foto=True, **ARGS)
    assert "PRÉVIA" in r and sessao.pendente is not None


# ---------- modelos e sessão ----------


def test_novo_chamado_do_whatsapp_exige_foto():
    base = {"veiculo_id": "v-hilux", "aberto_por": "p-joao", "categoria": "pneus"}
    with pytest.raises(ValidationError, match="precisa de foto"):
        NovoChamado(**base, descricao="furou", id_mensagem="w1")
    web = NovoChamado(**base, descricao="furou", id_mensagem="w2", origem="web")
    assert web.foto is None
    assert NovoChamado(**base, descricao="furou", id_mensagem="w3", foto=foto()).foto


def test_foto_por_sha256():
    sessao = Sessao()
    assert sessao.foto_por_sha256(foto(1).sha256) is None
    sessao.guardar_foto(foto(1))
    sessao.guardar_foto(foto(2))
    sessao.ultima_foto = None
    assert sessao.foto_por_sha256(foto(1).sha256) == foto(1)
    assert sessao.foto_por_sha256("0" * 64) is None


def test_documento_de_imagem_vale_como_foto():
    midia = do_webhook("documento_imagem").model_copy(update={"base64": IMAGEM_B64})
    assert midia.tipo == "documento" and midia.mimetype == "image/png" and e_imagem(midia)
    f = foto_de(midia)
    assert f is not None and f.mimetype == "image/png" and f.sha256 == SHA
    humana = mensagem_humana(mensagem(JOAO, "", "d1", midia), f)
    assert humana.content[1]["image_url"]["url"].startswith("data:image/png;base64,")
    assert e_imagem(Midia(tipo="documento", mimetype="IMAGE/JPEG"))
    assert not e_imagem(Midia(tipo="documento"))
    assert not e_imagem(None)


def test_figurinha_e_video_chegam_do_webhook_e_nao_valem():
    figurinha = do_webhook("figurinha")
    assert figurinha.tipo == "figurinha" and figurinha.mimetype == "image/webp"
    assert "figurinha" not in MIDIAS_BAIXAVEIS  # nem é baixada
    video = do_webhook("video")
    assert video.tipo == "video" and video.legenda == "barulho no motor"
    for midia in (figurinha, video):
        h = mensagem_humana(mensagem(JOAO, "", "f1", midia), foto_de(midia))
        assert isinstance(h.content, str) and "não vale como foto" in h.content


# ---------- fluxo completo pelo agente ----------


def novo_agente(*respostas, backend, checkpointer=None, agora=None, setor=None):
    m = modelo(*respostas)
    opcoes = {"agora": agora} if agora else {}
    ag = Agente(
        backend=backend,
        modelo=m,
        hoje=lambda: HOJE,
        checkpointer=checkpointer,
        setor=setor or SetorFrota(contato=CONTATO),
        **opcoes,
    )
    return ag, m


async def test_agente_sem_foto_pede_foto_e_com_foto_grava(backend):
    enviados = capturar_chamados(backend)
    ag, m = novo_agente(
        chamar("abrir_chamado", ARGS),
        "Para abrir o chamado, preciso de uma foto do dano. Pode me enviar?",
        chamar("abrir_chamado", ARGS, id_="call-2"),
        "Vou abrir o chamado de funilaria com a foto. Confirma?",
        chamar("confirmar_registro", id_="call-3"),
        "Chamado aberto.",
        backend=backend,
    )
    r1 = await ag.responder(mensagem(JOAO, "bati a porta traseira", "w1"))
    assert "foto" in r1 and "NÃO PREPARADO" in resposta_da_tool(m)
    assert ag.sessoes["p-joao"].pendente is None

    midia = Midia(tipo="imagem", mimetype="image/jpeg", base64=IMAGEM_B64)
    r2 = await ag.responder(mensagem(JOAO, "", "w2", midia))
    assert "Confirma?" in r2 and "PRÉVIA" in resposta_da_tool(m)
    r3 = await ag.responder(mensagem(JOAO, "sim", "w3"))
    assert r3 == "Chamado aberto."
    assert enviados[0].foto.sha256 == SHA and enviados[0].id_mensagem == "w3"


async def test_agente_figurinha_no_lugar_da_foto(backend):
    ag, m = novo_agente(
        chamar("abrir_chamado", ARGS),
        "Figurinha não serve. Preciso de uma foto do dano.",
        backend=backend,
    )
    midia = do_webhook("figurinha")
    await ag.responder(mensagem(JOAO, "", "s1", midia))
    humana = m.recebidas[0][-1]
    assert "figurinha" in humana.content and "não vale como foto" in humana.content
    assert "figurinha (sticker), que não vale como foto" in resposta_da_tool(m)
    assert ag.sessoes["p-joao"].pendente is None and ag.sessoes["p-joao"].ultima_foto is None


async def test_agente_reiniciou_entre_previa_e_sim(backend):
    saver = MemorySaver()
    ag1, _ = novo_agente(
        chamar("abrir_chamado", ARGS), "Confirma o chamado?", backend=backend, checkpointer=saver
    )
    midia = Midia(tipo="imagem", mimetype="image/jpeg", base64=IMAGEM_B64)
    await ag1.responder(mensagem(JOAO, "amassado na porta", "r1", midia))
    snap = await ag1.grafo.aget_state({"configurable": {"thread_id": JOAO}})
    assert snap.values["pendente"]["dados"]["foto_sha256"] == SHA

    ag2, m2 = novo_agente(
        chamar("confirmar_registro"),
        "Desculpe, a foto se perdeu. Pode enviar de novo?",
        backend=backend,
        checkpointer=saver,
    )
    r = await ag2.responder(mensagem(JOAO, "sim", "r2"))
    assert "foto" in r and resposta_da_tool(m2) == FOTO_PERDIDA
    assert len(backend.chamados_) == 3  # nada gravado
    snap = await ag2.grafo.aget_state({"configurable": {"thread_id": JOAO}})
    assert snap.values.get("pendente") is None


async def test_conversa_nova_nao_reaproveita_foto_antiga(backend):
    agora = [datetime(2026, 11, 28, 9, tzinfo=FUSO_MT)]
    ag, _ = novo_agente(
        "Recebi a foto.", "Preciso de uma foto do dano.", backend=backend, agora=lambda: agora[0]
    )
    midia = Midia(tipo="imagem", mimetype="image/jpeg", base64=IMAGEM_B64)
    await ag.responder(mensagem(JOAO, "", "c1", midia))
    sessao = ag.sessoes["p-joao"]
    assert sessao.ultima_foto is not None and isinstance(sessao.atendimento, AtendimentoAtivo)
    agora[0] += timedelta(hours=7)  # passou da inatividade: outra conversa
    await ag.responder(mensagem(JOAO, "bati o carro", "c2"))
    assert sessao.ultima_foto is None
