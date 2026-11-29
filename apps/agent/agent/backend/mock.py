"""Backend em memória com dados SIMULADOS (dados_simulados.json, simulado = true)."""

import json
import unicodedata
import uuid
from datetime import UTC, date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from agent.backend.modelos import (
    Abastecimento,
    Atendimento,
    AtualizacaoAtendimento,
    Chamado,
    Checklist,
    Comprovante,
    CotaPessoa,
    Filial,
    Multa,
    NovaUtilizacao,
    NovoAtendimento,
    NovoChamado,
    NovoChecklist,
    NovoComprovante,
    NovoRegistroKm,
    Pessoa,
    Posto,
    RegistroKm,
    RegraAbastecimento,
    Revisao,
    Utilizacao,
    Veiculo,
    normalizar_placa,
)

ARQUIVO_PADRAO = Path(__file__).with_name("dados_simulados.json")
FUSO_MT = timezone(timedelta(hours=-4))  # Cuiabá (igual a core.contexto; backend não importa core)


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
        ck = Checklist(
            id=f"ck-{novo.id_mensagem}",
            veiculo_id=novo.veiculo_id,
            condutor_id=novo.condutor_id,
            realizado_em=_agora(),
            km=novo.km if novo.km is not None else (veiculo.km_atual if veiculo else 0),
            itens_nok=novo.itens_nok,
        )
        self.checklists.append(ck)
        if veiculo is not None:
            # checklist em dia libera na hora o cartão travado por checklist vencido
            cartao = veiculo.cartao
            if cartao and "checklist" in (cartao.motivo or ""):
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


def _sem_acento(texto: str) -> str:
    sem = unicodedata.normalize("NFD", texto.casefold())
    return "".join(c for c in sem if not unicodedata.combining(c))


def _agora() -> datetime:
    return datetime.now(UTC)
