"""Agente LangGraph do WhatsApp da frota.

Uso pela integração: `await responder(msg)`. Para testes ou outro backend/modelo:

    configurar(Agente(backend=MockBackend(), modelo=modelo_falso))
"""

import asyncio
import base64
import binascii
import hashlib
import logging
from collections import OrderedDict
from collections.abc import Callable
from datetime import date, datetime, timedelta

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import MemorySaver

from agent.backend import BackendFrota, criar_backend
from agent.backend.modelos import Foto, NovoAtendimento, Pessoa
from agent.config import Settings, get_settings
from agent.contrato import MensagemRecebida, Midia
from agent.core.contexto import (
    FUSO_MT,
    AtendimentoAtivo,
    Contexto,
    Pendente,
    Sessao,
    e_imagem,
    rotulo_midia,
)
from agent.core.formato import para_whatsapp
from agent.core.gestores import (
    AtendimentoGestor,
    LimitePorHora,
    ResponderUsuario,
    msg_consentimento,
)
from agent.core.grafo import construir_grafo
from agent.core.memoria import Fechar, criar_checkpointer
from agent.core.prompt import (
    MARCA_AVISO,
    MARCA_LEMBRETE,
    lembrete_reserva,
    prompt_lembrete_checklist,
)
from agent.core.regras import PADRAO, Parametros, SetorFrota
from agent.core.roteamento import (
    MSG_MODO_CONDUTOR,
    MSG_MODO_GESTOR,
    MSG_SEM_MODO_GESTOR,
    Modo,
    comando_modo,
    modo_padrao,
    papel_analitico,
)
from agent.core.tools import criar_tools
from agent.openrouter import avisar_sem_creditos

log = logging.getLogger(__name__)

MSG_DESCONHECIDO = (
    "Olá! Este número não está cadastrado na frota da Amazônia Máquinas. "
    "Se você é colaborador, peça ao gestor da sua filial para cadastrar seu celular."
)
MSG_ERRO = (
    "Desculpe, tive uma instabilidade para responder agora. Pode enviar de novo em alguns minutos?"
)


def criar_modelo(settings: Settings) -> BaseChatModel:
    """ChatOpenAI apontando para o OpenRouter."""
    if not settings.openrouter_api_key:
        raise ValueError("OPENROUTER_API_KEY não configurada")
    from langchain_openai import ChatOpenAI

    return ChatOpenAI(
        model=settings.openrouter_model,
        base_url=settings.openrouter_base_url,
        api_key=settings.openrouter_api_key,
        temperature=0.2,
        max_tokens=settings.openrouter_max_tokens,
        timeout=60,
        max_retries=2,
    )


def _hoje_mt() -> date:
    return datetime.now(FUSO_MT).date()


def _agora_mt() -> datetime:
    return datetime.now(FUSO_MT)


def foto_de(midia: Midia | None) -> Foto | None:
    """Imagem que vale como foto (imagem ou documento image/*), com o SHA-256 (R5)."""
    if midia is None or not e_imagem(midia) or not midia.base64:
        return None
    try:
        bruto = base64.b64decode(midia.base64, validate=True)
    except (binascii.Error, ValueError):
        return None
    return Foto(
        mimetype=midia.mimetype or "image/jpeg",
        base64=midia.base64,
        sha256=hashlib.sha256(bruto).hexdigest(),
    )


def mensagem_humana(msg: MensagemRecebida, foto: Foto | None) -> HumanMessage:
    texto = msg.texto.strip()
    midia = msg.midia
    if midia and midia.legenda and midia.legenda not in texto:
        texto = f"{texto}\n{midia.legenda}".strip()
    if midia and midia.tipo == "localizacao" and midia.latitude is not None:
        texto += f"\n[localização enviada: {midia.latitude}, {midia.longitude}]"
    elif midia and not e_imagem(midia):
        texto += (
            f"\n[a pessoa enviou {rotulo_midia(midia)}; ainda não consigo abrir esse tipo de "
            "mídia e ele não vale como foto]"
        )
    elif midia and foto is None:
        texto += "\n[a pessoa enviou uma imagem, mas não consegui baixá-la]"
    if foto is None:
        return HumanMessage(content=texto.strip() or "(mensagem vazia)")
    return HumanMessage(
        content=[
            {"type": "text", "text": texto or "(foto enviada sem texto)"},
            {
                "type": "image_url",
                "image_url": {"url": f"data:{foto.mimetype};base64,{foto.base64}"},
            },
        ]
    )


def texto_final(mensagens: list) -> str:
    for m in reversed(mensagens):
        if isinstance(m, AIMessage) and not m.tool_calls:
            if isinstance(m.content, str):
                return m.content
            return "".join(b.get("text", "") if isinstance(b, dict) else str(b) for b in m.content)
    return ""


class Agente:
    def __init__(
        self,
        backend: BackendFrota,
        modelo: BaseChatModel,
        *,
        checkpointer: BaseCheckpointSaver | None = None,
        hoje: Callable[[], date] = _hoje_mt,
        agora: Callable[[], datetime] = _agora_mt,
        limite_passos: int = 12,
        parametros: Parametros = PADRAO,
        setor: SetorFrota | None = None,
        inatividade: timedelta = timedelta(hours=6),
        limite_perguntas_hora: int = 30,
        responder_usuario: ResponderUsuario | None = None,
    ) -> None:
        self.backend = backend
        self.modelo = modelo
        self.hoje = hoje
        self.agora = agora
        self.limite_passos = limite_passos
        self.inatividade = inatividade
        tools = criar_tools(backend, parametros, setor)
        self.checkpointer = checkpointer or MemorySaver()
        self.grafo = construir_grafo(modelo, tools, self.checkpointer)
        # usuários do sistema que não são condutores (#100): consentimento, limite e auditoria
        self.gestores = AtendimentoGestor(
            backend,
            responder=responder_usuario,
            limite=LimitePorHora(maximo=limite_perguntas_hora),
        )
        self.sessoes: dict[str, Sessao] = {}
        # modo escolhido por quem é condutor e gestor ("modo gestor" / "modo condutor")
        self.modos: dict[str, Modo] = {}
        self._respondidas: OrderedDict[str, str] = OrderedDict()
        self._fechar: Fechar | None = None

    async def fechar(self) -> None:
        """Libera as conexões do checkpointer (Postgres), se houver."""
        if self._fechar is not None:
            await self._fechar()
            self._fechar = None

    @classmethod
    def de_settings(cls, settings: Settings) -> "Agente":
        """Versão síncrona, sempre com memória local (MemorySaver)."""
        modelo, checkpointer = criar_modelo(settings), MemorySaver()
        return cls(
            backend=criar_backend(settings),
            modelo=modelo,
            checkpointer=checkpointer,
            responder_usuario=_analitico(settings, modelo, checkpointer),
            **_opcoes(settings),
        )

    @classmethod
    async def criar(cls, settings: Settings) -> "Agente":
        """Monta o agente com o checkpointer de CHECKPOINT_DB_URL (Postgres) se houver."""
        modelo = criar_modelo(settings)
        checkpointer, fechar = await criar_checkpointer(settings)
        agente = cls(
            backend=criar_backend(settings),
            modelo=modelo,
            checkpointer=checkpointer,
            responder_usuario=_analitico(settings, modelo, checkpointer),
            **_opcoes(settings),
        )
        agente._fechar = fechar
        return agente

    async def _sessao(self, pessoa_id: str, telefone: str) -> Sessao:
        """Sessão do número; na 1ª mensagem após um reinício, recupera do checkpoint o
        registro que esperava confirmação."""
        if pessoa_id in self.sessoes:
            return self.sessoes[pessoa_id]
        sessao = Sessao()
        snap = await self.grafo.aget_state({"configurable": {"thread_id": telefone}})
        valores = snap.values or {}
        if valores.get("pendente"):
            sessao.pendente = Pendente(**valores["pendente"])
        if valores.get("atendimento"):
            sessao.atendimento = AtendimentoAtivo(**valores["atendimento"])
        self.sessoes[pessoa_id] = sessao
        return sessao

    async def _garantir_atendimento(
        self, pessoa: Pessoa, sessao: Sessao, msg: MensagemRecebida, agora: datetime
    ) -> None:
        """Toda conversa tem uma OS desde a 1ª mensagem, aberta em silêncio. Sem mensagem
        pelo tempo de inatividade, a próxima abre outra. Falha aqui não trava a resposta."""
        at = sessao.atendimento
        if at is not None and agora - datetime.fromisoformat(at.ultima_atividade) <= (
            self.inatividade
        ):
            at.ultima_atividade = agora.isoformat()
            return
        if at is not None:
            # conversa nova: foto de outra conversa não serve para chamado nem comprovante
            sessao.ultima_foto = None
        try:
            veiculo = await self.backend.veiculo_do_condutor(pessoa.id)
            nova = await self.backend.abrir_atendimento(
                NovoAtendimento(
                    pessoa_id=pessoa.id,
                    veiculo_id=veiculo.id if veiculo else None,
                    id_mensagem=msg.id_mensagem,
                )
            )
        except Exception as exc:
            log.warning("os nao aberta id=%s erro=%s", msg.id_mensagem, type(exc).__name__)
            sessao.atendimento = None
            return
        sessao.atendimento = AtendimentoAtivo(
            id=nova.id, codigo=nova.codigo, ultima_atividade=agora.isoformat()
        )
        log.info("os aberta id=%s", msg.id_mensagem)

    async def responder(self, msg: MensagemRecebida) -> str:
        # webhook reentregue: mesma mensagem, mesma resposta, sem rodar o modelo de novo
        if msg.id_mensagem in self._respondidas:
            return self._respondidas[msg.id_mensagem]
        try:
            resposta = await self._responder(msg)
        except Exception as exc:
            avisar_sem_creditos(log, exc)
            log.exception("falha ao responder %s", msg.id_mensagem)
            return MSG_ERRO
        self._respondidas[msg.id_mensagem] = resposta
        while len(self._respondidas) > 1000:
            self._respondidas.popitem(last=False)
        return resposta

    async def _responder(self, msg: MensagemRecebida) -> str:
        pessoa = await self.backend.pessoa_por_telefone(msg.numero)
        if pessoa is None:
            # não é condutor: talvez um usuário do sistema (gestor ou diretoria)
            return await self.gestores.responder(msg) or MSG_DESCONHECIDO
        por_modo = await self._por_modo(pessoa, msg)
        if por_modo is not None:
            return por_modo
        sessao = await self._sessao(pessoa.id, pessoa.telefone)
        agora = self.agora()
        await self._garantir_atendimento(pessoa, sessao, msg, agora)
        foto = foto_de(msg.midia)
        if foto is not None:
            sessao.guardar_foto(foto)
        ctx = Contexto(
            pessoa=pessoa,
            filial=await self.backend.filial(pessoa.filial_id),
            id_mensagem=msg.id_mensagem,
            hoje=self.hoje(),
            sessao=sessao,
            agora=agora,
            midia=msg.midia,
        )
        config = {
            "configurable": {"thread_id": pessoa.telefone, "contexto": ctx},
            "recursion_limit": self.limite_passos * 2 + 1,
        }
        estado = await self.grafo.ainvoke({"messages": [mensagem_humana(msg, foto)]}, config=config)
        return para_whatsapp(texto_final(estado["messages"])) or MSG_ERRO

    async def _por_modo(self, pessoa: Pessoa, msg: MensagemRecebida) -> str | None:
        """Troca de modo e resposta do modo gestor; None = segue no grafo do condutor."""
        pedido = comando_modo(msg.texto)
        if pedido == "condutor":
            self.modos[pessoa.telefone] = "condutor"
            return MSG_MODO_CONDUTOR
        if pedido == "gestor":
            ident = await self.gestores.identificar(msg)
            if ident is None or not papel_analitico(ident.papeis):
                self.modos[pessoa.telefone] = "condutor"
                return MSG_SEM_MODO_GESTOR
            self.modos[pessoa.telefone] = "gestor"
            return MSG_MODO_GESTOR if ident.consentimento else msg_consentimento(ident.nome_curto)
        if (self.modos.get(pessoa.telefone) or modo_padrao(pessoa)) != "gestor":
            return None
        # modo gestor: a API não conhece a pessoa como usuário = grafo do condutor (#40)
        return await self.gestores.responder(msg)

    async def cobrar_checklist(
        self, pessoa: Pessoa, placa: str, ultimo_checklist_em: datetime | None
    ) -> str:
        """Redige com a LLM o lembrete do checklist semanal. Sem tools: os dados vêm do
        pedido. Se o modelo falhar ou não devolver texto, usa o texto fixo de reserva."""
        nome = pessoa.nome.split()[0]
        dias = None
        if ultimo_checklist_em is not None:
            dias = max(0, (self.hoje() - ultimo_checklist_em.astimezone(FUSO_MT).date()).days)
        try:
            resposta = await self.modelo.ainvoke(
                [
                    SystemMessage(prompt_lembrete_checklist(nome, placa, dias)),
                    HumanMessage("Escreva a mensagem de lembrete."),
                ]
            )
            texto = para_whatsapp(texto_final([resposta]))
        except Exception as exc:
            avisar_sem_creditos(log, exc)
            log.warning("lembrete sem llm erro=%s", type(exc).__name__)
            texto = ""
        return texto or lembrete_reserva(nome, placa)

    async def registrar_lembrete(self, telefone: str, texto: str) -> None:
        """Grava o lembrete enviado no histórico do número (thread_id = telefone), para o
        agente saber do que se trata quando a pessoa responder."""
        await self.grafo.aupdate_state(
            {"configurable": {"thread_id": telefone}},
            {"messages": [HumanMessage(MARCA_LEMBRETE), AIMessage(texto)]},
            as_node="agente",
        )

    async def registrar_aviso(self, telefone: str, texto: str) -> None:
        """Grava o aviso ativo (C1) no histórico do número, para o agente entender a resposta
        ("aprovar", "checklist")."""
        await self.grafo.aupdate_state(
            {"configurable": {"thread_id": telefone}},
            {"messages": [HumanMessage(MARCA_AVISO), AIMessage(texto)]},
            as_node="agente",
        )


def _analitico(
    settings: Settings, modelo: BaseChatModel, checkpointer: BaseCheckpointSaver
) -> ResponderUsuario | None:
    """Grafo analítico (#101) com a API real; no mock fica o aviso "em breve" da #100."""
    from agent import analitico  # import tardio: o pacote usa core.gestores

    if not analitico.disponivel(settings):
        return None
    return analitico.criar_responder(settings, modelo, checkpointer)


def _opcoes(settings: Settings) -> dict:
    return {
        "parametros": Parametros.de_janela(settings.abastecimento_janela),
        "setor": SetorFrota.de_texto(settings.setor_frota_contato, settings.setor_frota_horario),
        "inatividade": timedelta(hours=settings.atendimento_inatividade_h),
        "limite_perguntas_hora": settings.agente_limite_perguntas_hora,
    }


_agente: Agente | None = None
_trava = asyncio.Lock()


def configurar(agente: Agente | None) -> None:
    """Injeta o agente usado por `responder` (None volta ao padrão das Settings)."""
    global _agente
    _agente = agente


async def obter_agente() -> Agente:
    global _agente
    async with _trava:
        if _agente is None:
            _agente = await Agente.criar(get_settings())
    return _agente


async def encerrar() -> None:
    """Fecha as conexões do agente padrão (chamado no shutdown do app)."""
    global _agente
    if _agente is not None:
        await _agente.fechar()
        _agente = None


async def responder(msg: MensagemRecebida) -> str:
    """Recebe uma mensagem do WhatsApp e devolve o texto da resposta."""
    try:
        agente = await obter_agente()
    except Exception:
        log.exception("agente não configurado")
        return MSG_ERRO
    return await agente.responder(msg)


__all__ = ["Agente", "configurar", "criar_modelo", "encerrar", "obter_agente", "responder"]
