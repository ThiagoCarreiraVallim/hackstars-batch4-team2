"""Backend em memória com dados SIMULADOS (dados_simulados.json, simulado = true)."""

import json
import unicodedata
import uuid
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from agent.backend.base import JaAprovado
from agent.backend.modelos import (
    Abastecimento,
    AprovacaoChecklist,
    Atendimento,
    AtualizacaoAtendimento,
    Chamado,
    Checklist,
    ChecklistAprovado,
    ChecklistSemana,
    Comprovante,
    CotaPessoa,
    Filial,
    GastoCategoria,
    IdentidadeAgente,
    Multa,
    NovaUtilizacao,
    NovoAtendimento,
    NovoChamado,
    NovoChecklist,
    NovoComprovante,
    NovoRegistroKm,
    PerguntaAgente,
    Pessoa,
    Posto,
    RegistroKm,
    RegraAbastecimento,
    Revisao,
    UsuarioVeiculo,
    Utilizacao,
    Veiculo,
    normalizar_placa,
)

ARQUIVO_PADRAO = Path(__file__).with_name("dados_simulados.json")
FUSO_MT = timezone(timedelta(hours=-4))  # Cuiabá (igual a core.contexto; backend não importa core)

# Usuários do sistema que não são condutores (#100): diretoria fala com o agente. SIMULADO.
USUARIOS_SIMULADOS: tuple[dict[str, Any], ...] = (
    {
        "id": "u-diretoria",
        "nome": "Helena Prado",
        "telefone": "5566999990090",
        "papeis": ["diretoria"],
    },
)


def variantes_telefone(numero: str) -> set[str]:
    """Mesmo celular com e sem o nono dígito (o WhatsApp às vezes manda sem)."""
    d = "".join(c for c in numero if c.isdigit())
    variantes = {d}
    if d.startswith("55") and len(d) == 13 and d[4] == "9":
        variantes.add(d[:4] + d[5:])
    if d.startswith("55") and len(d) == 12:
        variantes.add(d[:4] + "9" + d[4:])
    return variantes


class MockBackend:
    def __init__(
        self, dados: dict[str, Any] | None = None, apelidos: dict[str, str] | None = None
    ) -> None:
        # apelidos: telefone real -> id de pessoa simulada (testar pelo WhatsApp de verdade)
        self.apelidos = {
            v: pessoa_id
            for tel, pessoa_id in (apelidos or {}).items()
            for v in variantes_telefone(tel)
        }
        if dados is None:
            dados = json.loads(ARQUIVO_PADRAO.read_text(encoding="utf-8"))
        self.filiais_ = [Filial(**f) for f in dados["filiais"]]
        self.pessoas = [Pessoa(**p) for p in dados["pessoas"]]
        self.veiculos = [Veiculo(**v) for v in dados["veiculos"]]
        self.checklists = [Checklist(**c) for c in dados["checklists"]]
        self.abastecimentos_ = [Abastecimento(**a) for a in dados["abastecimentos"]]
        self.chamados_ = [Chamado(**c) for c in dados["chamados"]]
        self.multas_ = [Multa(**m) for m in dados["multas"]]
        self.revisoes_ = [Revisao(**r) for r in dados["revisoes"]]
        # cota pessoal (litros/mês), postos da rede e regras F14: tudo SIMULADO
        self.cotas_ = {p["id"]: p.get("cota_litros_mes") for p in dados["pessoas"]}
        self.postos_ = [Posto(**p) for p in dados.get("postos", [])]
        self.regras_ = {
            k: RegraAbastecimento(**r) for k, r in dados.get("regras_abastecimento", {}).items()
        }
        self.registros_km: list[RegistroKm] = []
        self.comprovantes: list[Comprovante] = []
        self.utilizacoes: list[Utilizacao] = []
        self.atendimentos: list[Atendimento] = []
        self.departamentos_ = {d["id"]: d["nome"] for d in dados.get("departamentos", [])}
        self.relogio: Callable[[], datetime] = _agora  # testes fixam o relógio do C2
        self.usuarios_agente = [dict(u) for u in USUARIOS_SIMULADOS]
        self.consentimentos: dict[str, bool] = {}
        self.perguntas: list[PerguntaAgente] = []

    # --- consulta ---
    async def pessoa_por_telefone(self, telefone: str) -> Pessoa | None:
        alvo = variantes_telefone(telefone)
        apelido = next((self.apelidos[t] for t in alvo if t in self.apelidos), None)
        if apelido is not None:
            p = next((p for p in self.pessoas if p.ativo and p.id == apelido), None)
            return p.model_copy(update={"telefone": telefone}) if p else None
        return next((p for p in self.pessoas if p.ativo and p.telefone in alvo), None)

    async def filial(self, filial_id: str) -> Filial | None:
        return next((f for f in self.filiais_ if f.id == filial_id), None)

    async def filiais(self) -> list[Filial]:
        return list(self.filiais_)

    async def veiculo_do_condutor(self, condutor_id: str) -> Veiculo | None:
        return next((v for v in self.veiculos if v.condutor_id == condutor_id), None)

    async def veiculo_por_placa(self, placa: str) -> Veiculo | None:
        p = normalizar_placa(placa)
        return next((v for v in self.veiculos if v.placa == p), None)

    async def veiculos_da_filial(self, filial_id: str) -> list[Veiculo]:
        return [v for v in self.veiculos if v.filial_id == filial_id]

    async def ultimo_checklist(self, veiculo_id: str) -> Checklist | None:
        do_veiculo = [c for c in self.checklists if c.veiculo_id == veiculo_id]
        return max(do_veiculo, key=lambda c: c.realizado_em, default=None)

    async def abastecimentos(self, veiculo_id: str, desde: date) -> list[Abastecimento]:
        lista = [
            a for a in self.abastecimentos_ if a.veiculo_id == veiculo_id and a.data.date() >= desde
        ]
        return sorted(lista, key=lambda a: a.data)

    async def chamados(
        self, *, veiculo_id: str | None = None, aberto_por: str | None = None
    ) -> list[Chamado]:
        return [
            c
            for c in self.chamados_
            if (veiculo_id is None or c.veiculo_id == veiculo_id)
            and (aberto_por is None or c.aberto_por == aberto_por)
        ]

    async def multas(
        self, *, veiculo_id: str | None = None, condutor_id: str | None = None
    ) -> list[Multa]:
        return [
            m
            for m in self.multas_
            if (veiculo_id is None or m.veiculo_id == veiculo_id)
            and (condutor_id is None or m.condutor_id == condutor_id)
        ]

    async def revisoes(self, veiculo_id: str) -> list[Revisao]:
        return [r for r in self.revisoes_ if r.veiculo_id == veiculo_id]

    # --- captação: mesma id_mensagem devolve o registro já gravado ---
    async def registrar_km(self, novo: NovoRegistroKm) -> RegistroKm:
        for r in self.registros_km:
            if r.id_mensagem == novo.id_mensagem:
                return r
        reg = RegistroKm(**novo.model_dump(), id=str(uuid.uuid4()), registrado_em=_agora())
        self.registros_km.append(reg)
        for v in self.veiculos:
            if v.id == novo.veiculo_id and novo.km > v.km_atual:
                v.km_atual = novo.km
        return reg

    async def abrir_chamado(self, novo: NovoChamado) -> Chamado:
        for c in self.chamados_:
            if c.id_mensagem == novo.id_mensagem:
                return c
        chamado = Chamado(
            id=str(uuid.uuid4()),
            veiculo_id=novo.veiculo_id,
            aberto_por=novo.aberto_por,
            canal=novo.origem,
            categoria=novo.categoria,
            prioridade=novo.prioridade,
            status="aberto",
            descricao=novo.descricao,
            aberto_em=_agora(),
            id_mensagem=novo.id_mensagem,
            tem_foto=novo.foto is not None,
        )
        self.chamados_.append(chamado)
        return chamado

    async def registrar_comprovante(self, novo: NovoComprovante) -> Comprovante:
        for c in self.comprovantes:
            if c.id_mensagem == novo.id_mensagem:
                return c
        comp = Comprovante(**novo.model_dump(), id=str(uuid.uuid4()), registrado_em=_agora())
        self.comprovantes.append(comp)
        return comp

    async def registrar_checklist(self, novo: NovoChecklist) -> Checklist:
        for c in self.checklists:
            if c.id == f"ck-{novo.id_mensagem}":
                return c
        veiculo = next((v for v in self.veiculos if v.id == novo.veiculo_id), None)
        agora = self.relogio()
        status, _, aprovacao_ate = self._situacao(novo.veiculo_id, agora)
        if status == "bloqueado":
            aprovacao_ate = agora + timedelta(minutes=10)  # APROVACAO_AUTOMATICA do C2
        ck = Checklist(
            id=f"ck-{novo.id_mensagem}",
            veiculo_id=novo.veiculo_id,
            condutor_id=novo.condutor_id,
            realizado_em=agora,
            km=novo.km if novo.km is not None else (veiculo.km_atual if veiculo else 0),
            itens_nok=novo.itens_nok,
            prazo_situacao="em_aprovacao" if aprovacao_ate else "no_prazo",
            aprovacao_ate=aprovacao_ate,
        )
        self.checklists.append(ck)
        if veiculo is not None:
            # no prazo libera na hora o cartão travado por checklist vencido; fora do prazo
            # espera a aprovação (do gestor ou automática em 10 min)
            cartao = veiculo.cartao
            if aprovacao_ate is None and cartao and "checklist" in (cartao.motivo or ""):
                veiculo.cartao = cartao.model_copy(update={"status": "liberado", "motivo": None})
            if novo.km and novo.km > veiculo.km_atual:
                veiculo.km_atual = novo.km
        return ck

    async def registrar_utilizacao(self, novo: NovaUtilizacao) -> Utilizacao:
        for u in self.utilizacoes:
            if u.id_mensagem == novo.id_mensagem:
                return u
        reg = Utilizacao(**novo.model_dump(), id=str(uuid.uuid4()), registrado_em=_agora())
        self.utilizacoes.append(reg)
        for v in self.veiculos:
            if v.id == novo.veiculo_id and novo.km > v.km_atual:
                v.km_atual = novo.km
        return reg

    # --- OS do atendimento ---
    async def abrir_atendimento(self, novo: NovoAtendimento) -> Atendimento:
        for a in self.atendimentos:
            if a.id_mensagem == novo.id_mensagem:
                return a
        agora = _agora()
        do_dia = sum(1 for a in self.atendimentos if a.aberto_em.date() == agora.date())
        at = Atendimento(
            id=str(uuid.uuid4()),
            codigo=f"OS-{agora:%Y%m%d}-{do_dia + 1:04d}",
            pessoa_id=novo.pessoa_id,
            veiculo_id=novo.veiculo_id,
            canal=novo.canal,
            aberto_em=agora,
            id_mensagem=novo.id_mensagem,
        )
        self.atendimentos.append(at)
        return at

    async def atualizar_atendimento(
        self, atendimento_id: str, mudanca: AtualizacaoAtendimento
    ) -> Atendimento:
        for i, a in enumerate(self.atendimentos):
            if a.id == atendimento_id:
                campos = mudanca.model_dump(exclude_none=True)
                self.atendimentos[i] = a.model_copy(update={**campos, "atualizado_em": _agora()})
                return self.atendimentos[i]
        raise KeyError(atendimento_id)

    # --- C2: checklist semanal (regra copiada do domain) e C3: gastos simulados ---
    def _situacao(self, veiculo_id: str, agora: datetime):
        # import tardio: agent.core importa agent.backend (ciclo no carregamento)
        from agent.core.checklist_semanal import situacao_semana

        do_veiculo = [c for c in self.checklists if c.veiculo_id == veiculo_id]
        # recusado pela gestão não conta como entrega
        entregues = [
            c.realizado_em
            for c in do_veiculo
            if c.prazo_situacao not in ("em_aprovacao", "recusado")
        ]
        em_aprovacao = [c for c in do_veiculo if c.prazo_situacao == "em_aprovacao"]
        pendente = max(em_aprovacao, key=lambda c: c.realizado_em, default=None)
        par = (pendente.realizado_em, pendente.aprovacao_ate) if pendente else None
        return situacao_semana(entregues, par, agora)  # type: ignore[arg-type]

    async def checklists_semana(
        self,
        *,
        filial_id: str | None = None,
        departamento: str | None = None,
        veiculo_id: str | None = None,
    ) -> list[ChecklistSemana]:
        agora = self.relogio()
        linhas = []
        for v in self.veiculos:
            if (
                (filial_id and v.filial_id != filial_id)
                or (departamento and v.departamento_id != departamento)
                or (veiculo_id and v.id != veiculo_id)
            ):
                continue
            status, prazo, aprovacao_ate = self._situacao(v.id, agora)
            ultimo = await self.ultimo_checklist(v.id)
            condutor = next((p for p in self.pessoas if p.id == v.condutor_id), None)
            linhas.append(
                ChecklistSemana(
                    veiculo_id=v.id,
                    placa=v.placa,
                    modelo=v.modelo,
                    departamento=self.departamentos_.get(v.departamento_id or ""),
                    usuarios=[UsuarioVeiculo(pessoa_id=condutor.id, nome=condutor.nome)]
                    if condutor
                    else [],
                    status=status,
                    prazo=prazo,
                    ultimo_checklist_em=ultimo.realizado_em if ultimo else None,
                    aprovacao_ate=aprovacao_ate,
                    checklist_id=ultimo.id if ultimo else None,
                )
            )
        return linhas

    async def aprovar_checklist(
        self, checklist_id: str, aprovacao: AprovacaoChecklist
    ) -> ChecklistAprovado:
        i, ck = next((i, c) for i, c in enumerate(self.checklists) if c.id == checklist_id)
        veiculo = next(v for v in self.veiculos if v.id == ck.veiculo_id)
        agora = self.relogio()
        ainda = ck.prazo_situacao == "em_aprovacao" and (
            ck.aprovacao_ate is None or ck.aprovacao_ate > agora
        )
        if not ainda:
            raise JaAprovado(checklist_id)
        self.checklists[i] = ck.model_copy(update={"prazo_situacao": "aprovado_gestor"})
        cartao = veiculo.cartao
        if cartao and "checklist" in (cartao.motivo or ""):
            veiculo.cartao = cartao.model_copy(update={"status": "liberado", "motivo": None})
        return ChecklistAprovado(
            id=ck.id,
            veiculo_id=veiculo.id,
            placa=veiculo.placa,
            prazo_situacao="aprovado_gestor",
            aprovado_em=agora,
        )

    async def gastos_mes(
        self, *, mes: str, filial_id: str | None, departamento: str | None = None
    ) -> list[GastoCategoria] | None:
        veiculos = [
            v
            for v in self.veiculos
            if (filial_id is None or v.filial_id == filial_id)
            and (departamento is None or v.departamento_id == departamento)
        ]
        ids = {v.id for v in veiculos}
        combustivel = sum(
            a.valor
            for a in self.abastecimentos_
            if a.veiculo_id in ids and a.status == "aprovado" and f"{a.data:%Y-%m}" == mes
        )
        # simulado: manutenção fixa por veículo e locação só dos locados
        manutencao = 420.0 * len(veiculos)
        locacao = 3_150.0 * sum(1 for v in veiculos if v.contrato not in (None, "proprio"))
        return [
            GastoCategoria(categoria="combustivel", valor=round(combustivel, 2)),
            GastoCategoria(categoria="manutencao", valor=manutencao),
            GastoCategoria(categoria="locacao", valor=locacao),
        ]

    # --- cota, postos e regra vigente (dados SIMULADOS) ---
    async def cota_pessoa(self, pessoa_id: str, mes: str) -> CotaPessoa | None:
        if pessoa_id not in self.cotas_:
            return None
        # o mock não guarda o condutor do abastecimento: usa o condutor do veículo
        veiculos = {v.id for v in self.veiculos if v.condutor_id == pessoa_id}
        do_mes = [
            a
            for a in self.abastecimentos_
            if a.veiculo_id in veiculos
            and a.status == "aprovado"
            and a.data.astimezone(FUSO_MT).strftime("%Y-%m") == mes
        ]
        consumido = round(sum(a.litros for a in do_mes), 2)
        cota = self.cotas_[pessoa_id]
        if cota is None:
            situacao, restante, percentual = "sem_cota", None, None
        else:
            restante = max(0.0, round(cota - consumido, 2))
            percentual = round(consumido / cota * 100, 1)
            situacao = "esgotada" if restante <= 0 else "atencao" if percentual >= 80 else "ok"
        return CotaPessoa(
            pessoa_id=pessoa_id,
            mes=mes,
            cota_litros_mes=cota,
            consumido_litros=consumido,
            restante_litros=restante,
            percentual_usado=percentual,
            situacao=situacao,
            abastecimentos=len(do_mes),
        )

    async def postos(self, *, produto: str, cidade: str, limite: int = 10) -> list[Posto]:
        alvo = _sem_acento(cidade)
        com_preco = [
            p
            for p in self.postos_
            if alvo in _sem_acento(p.cidade or "") and p.preco(produto) is not None
        ]
        return sorted(com_preco, key=lambda p: p.preco(produto).preco)[:limite]  # type: ignore[union-attr]

    async def regra_abastecimento_vigente(self, veiculo_id: str) -> RegraAbastecimento | None:
        return self.regras_.get(veiculo_id) or self.regras_.get("geral")

    # --- quem fala com o agente (#100) ---
    async def identidade(self, telefone: str) -> IdentidadeAgente:
        pessoa = await self.pessoa_por_telefone(telefone)
        if pessoa is not None:
            return IdentidadeAgente(
                tipo="condutor",
                condutor_id=pessoa.id,
                papeis=[pessoa.papel],
                nome_curto=pessoa.nome.split()[0],
            )
        alvo = variantes_telefone(telefone)
        u = next((u for u in self.usuarios_agente if u["telefone"] in alvo), None)
        if u is None:
            return IdentidadeAgente(tipo="desconhecido")
        return IdentidadeAgente(
            tipo="usuario",
            usuario_id=u["id"],
            papeis=list(u["papeis"]),
            nome_curto=u["nome"].split()[0],
            consentimento=self.consentimentos.get(u["id"], False),
        )

    async def definir_consentimento(self, usuario_id: str, aceito: bool) -> None:
        self.consentimentos[usuario_id] = aceito

    async def registrar_pergunta(self, pergunta: PerguntaAgente) -> None:
        self.perguntas.append(pergunta)


def _sem_acento(texto: str) -> str:
    sem = unicodedata.normalize("NFD", texto.casefold())
    return "".join(c for c in sem if not unicodedata.combining(c))


def _agora() -> datetime:
    return datetime.now(UTC)
