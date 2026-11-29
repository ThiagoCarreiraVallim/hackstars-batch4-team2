"""Cliente REST do backend da frota (a API real ainda não existe: rotas ASSUMIDAS).

Rotas assumidas (JSON, campos iguais a `backend/modelos.py`):

    GET  /pessoas?telefone={digitos}                -> Pessoa            (404 = desconhecido)
    GET  /filiais                                   -> [Filial]
    GET  /filiais/{id}                              -> Filial            (404 = não existe)
    GET  /filiais/{id}/veiculos                     -> [Veiculo]
    GET  /veiculos?condutor_id={id}                 -> [Veiculo]         (usa o primeiro)
    GET  /veiculos/placa/{placa}                    -> Veiculo           (404 = não existe)
    GET  /veiculos/{id}/checklists/ultimo           -> Checklist         (404 = nenhum)
    GET  /veiculos/{id}/abastecimentos?desde=AAAA-MM-DD -> [Abastecimento]
    GET  /veiculos/{id}/revisoes                    -> [Revisao]
    GET  /chamados?veiculo_id=&aberto_por=          -> [Chamado]
    GET  /multas?veiculo_id=&condutor_id=           -> [Multa]
    POST /km-registros                              <- NovoRegistroKm  -> RegistroKm
    POST /chamados                                  <- NovoChamado     -> Chamado
    POST /abastecimentos/comprovantes               <- NovoComprovante -> Comprovante
    POST /checklists                                <- NovoChecklist   -> Checklist
    POST /utilizacoes                               <- NovaUtilizacao  -> Utilizacao
    POST /atendimentos                              <- NovoAtendimento -> Atendimento (OS)
    PATCH /atendimentos/{id}                        <- AtualizacaoAtendimento -> Atendimento
    GET  /pessoas/{id}/cota-combustivel?mes=AAAA-MM -> CotaPessoa        (404 = None)
    GET  /postos?produto=&cidade=&limite=           -> [Posto]           (mais barato primeiro)
    GET  /regras-abastecimento/vigente?veiculo_id=  -> RegraAbastecimento (404 = None)
    GET  /checklists/semana?filial_id=&departamento=&veiculo_id= -> [ChecklistSemana] (C2)
    POST /checklists/{id}/aprovar                   <- AprovacaoChecklist -> ChecklistAprovado
                                                       (C2; 409 = JaAprovado)
    GET  /indicadores/gastos?de=&ate=&filial_id=&departamento=&agrupar=categoria
                                                    -> {linhas:[{categoria, valor}]} (C3)
    GET  /agente/identidade?telefone={digitos}     -> IdentidadeAgente  (404 = desconhecido)
    POST /agente/consentimento                     <- {usuario_id, aceito} (SIM / SAIR, LGPD)
    POST /agente/perguntas                         <- PerguntaAgente  (audit_log, sem texto)

Toda gravação manda o header `Idempotency-Key: {id_mensagem}`; o backend deve devolver
o mesmo registro se a chave se repetir.
"""

from datetime import date
from typing import Any

import httpx
from pydantic import BaseModel, TypeAdapter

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
    Utilizacao,
    Veiculo,
    normalizar_placa,
)


class HttpBackend:
    def __init__(
        self, base_url: str, *, token: str | None = None, client: httpx.AsyncClient | None = None
    ) -> None:
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        self._client = client or httpx.AsyncClient(base_url=base_url, headers=headers, timeout=10)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _get(self, url: str, params: dict[str, Any] | None = None) -> Any | None:
        params = {k: v for k, v in (params or {}).items() if v is not None}
        r = await self._client.get(url, params=params)
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return r.json()

    async def _post(self, url: str, corpo: BaseModel) -> Any:
        r = await self._client.post(
            url,
            json=corpo.model_dump(mode="json"),
            headers={"Idempotency-Key": corpo.id_mensagem},  # type: ignore[attr-defined]
        )
        r.raise_for_status()
        return r.json()

    async def _patch(self, url: str, corpo: BaseModel) -> Any:
        r = await self._client.patch(url, json=corpo.model_dump(mode="json", exclude_none=True))
        r.raise_for_status()
        return r.json()

    @staticmethod
    def _um[T](tipo: type[T], dados: Any) -> T | None:
        return None if dados is None else TypeAdapter(tipo).validate_python(dados)

    @staticmethod
    def _lista[T](tipo: type[T], dados: Any) -> list[T]:
        return TypeAdapter(list[tipo]).validate_python(dados or [])

    async def pessoa_por_telefone(self, telefone: str) -> Pessoa | None:
        digitos = "".join(c for c in telefone if c.isdigit())
        return self._um(Pessoa, await self._get("/pessoas", {"telefone": digitos}))

    async def filial(self, filial_id: str) -> Filial | None:
        return self._um(Filial, await self._get(f"/filiais/{filial_id}"))

    async def filiais(self) -> list[Filial]:
        return self._lista(Filial, await self._get("/filiais"))

    async def veiculo_do_condutor(self, condutor_id: str) -> Veiculo | None:
        lista = self._lista(Veiculo, await self._get("/veiculos", {"condutor_id": condutor_id}))
        return lista[0] if lista else None

    async def veiculo_por_placa(self, placa: str) -> Veiculo | None:
        return self._um(Veiculo, await self._get(f"/veiculos/placa/{normalizar_placa(placa)}"))

    async def veiculos_da_filial(self, filial_id: str) -> list[Veiculo]:
        return self._lista(Veiculo, await self._get(f"/filiais/{filial_id}/veiculos"))

    async def ultimo_checklist(self, veiculo_id: str) -> Checklist | None:
        return self._um(Checklist, await self._get(f"/veiculos/{veiculo_id}/checklists/ultimo"))

    async def abastecimentos(self, veiculo_id: str, desde: date) -> list[Abastecimento]:
        dados = await self._get(
            f"/veiculos/{veiculo_id}/abastecimentos", {"desde": desde.isoformat()}
        )
        return self._lista(Abastecimento, dados)

    async def chamados(
        self, *, veiculo_id: str | None = None, aberto_por: str | None = None
    ) -> list[Chamado]:
        dados = await self._get("/chamados", {"veiculo_id": veiculo_id, "aberto_por": aberto_por})
        return self._lista(Chamado, dados)

    async def multas(
        self, *, veiculo_id: str | None = None, condutor_id: str | None = None
    ) -> list[Multa]:
        dados = await self._get("/multas", {"veiculo_id": veiculo_id, "condutor_id": condutor_id})
        return self._lista(Multa, dados)

    async def revisoes(self, veiculo_id: str) -> list[Revisao]:
        return self._lista(Revisao, await self._get(f"/veiculos/{veiculo_id}/revisoes"))

    async def registrar_km(self, novo: NovoRegistroKm) -> RegistroKm:
        return RegistroKm.model_validate(await self._post("/km-registros", novo))

    async def abrir_chamado(self, novo: NovoChamado) -> Chamado:
        return Chamado.model_validate(await self._post("/chamados", novo))

    async def registrar_comprovante(self, novo: NovoComprovante) -> Comprovante:
        return Comprovante.model_validate(await self._post("/abastecimentos/comprovantes", novo))

    async def registrar_checklist(self, novo: NovoChecklist) -> Checklist:
        return Checklist.model_validate(await self._post("/checklists", novo))

    async def registrar_utilizacao(self, novo: NovaUtilizacao) -> Utilizacao:
        return Utilizacao.model_validate(await self._post("/utilizacoes", novo))

    async def abrir_atendimento(self, novo: NovoAtendimento) -> Atendimento:
        return Atendimento.model_validate(await self._post("/atendimentos", novo))

    async def atualizar_atendimento(
        self, atendimento_id: str, mudanca: AtualizacaoAtendimento
    ) -> Atendimento:
        dados = await self._patch(f"/atendimentos/{atendimento_id}", mudanca)
        return Atendimento.model_validate(dados)

    # --- cota, postos e regra vigente ---
    async def cota_pessoa(self, pessoa_id: str, mes: str) -> CotaPessoa | None:
        dados = await self._get(f"/pessoas/{pessoa_id}/cota-combustivel", {"mes": mes})
        return self._um(CotaPessoa, dados)

    async def postos(self, *, produto: str, cidade: str, limite: int = 10) -> list[Posto]:
        dados = await self._get("/postos", {"produto": produto, "cidade": cidade, "limite": limite})
        return self._lista(Posto, dados)

    async def regra_abastecimento_vigente(self, veiculo_id: str) -> RegraAbastecimento | None:
        dados = await self._get("/regras-abastecimento/vigente", {"veiculo_id": veiculo_id})
        return self._um(RegraAbastecimento, dados)

    # --- C2: checklist semanal e C3: gastos do mês ---
    async def checklists_semana(
        self,
        *,
        filial_id: str | None = None,
        departamento: str | None = None,
        veiculo_id: str | None = None,
    ) -> list[ChecklistSemana]:
        filtros = {"filial_id": filial_id, "departamento": departamento, "veiculo_id": veiculo_id}
        return self._lista(ChecklistSemana, await self._get("/checklists/semana", filtros))

    async def aprovar_checklist(
        self, checklist_id: str, aprovacao: AprovacaoChecklist
    ) -> ChecklistAprovado:
        try:
            dados = await self._post(f"/checklists/{checklist_id}/aprovar", aprovacao)
        except httpx.HTTPStatusError as erro:
            if erro.response.status_code == 409:
                raise JaAprovado(checklist_id) from erro
            raise
        return ChecklistAprovado.model_validate(dados)

    async def gastos_mes(
        self, *, mes: str, filial_id: str | None, departamento: str | None = None
    ) -> list[GastoCategoria] | None:
        params = {
            "de": mes,
            "ate": mes,
            "filial_id": filial_id,
            "departamento": departamento,
            "agrupar": "categoria",
        }
        dados = await self._get("/indicadores/gastos", params)
        if dados is None:
            return None
        linhas = TypeAdapter(list[GastoCategoria]).validate_python(dados.get("linhas") or [])
        soma: dict[str, float] = {}
        for linha in linhas:
            soma[linha.categoria] = soma.get(linha.categoria, 0.0) + linha.valor
        return [GastoCategoria(categoria=c, valor=v) for c, v in soma.items()]

    # --- quem fala com o agente (#100) ---
    async def identidade(self, telefone: str) -> IdentidadeAgente:
        digitos = "".join(c for c in telefone if c.isdigit())
        dados = await self._get("/agente/identidade", {"telefone": digitos})
        if dados is None:
            return IdentidadeAgente(tipo="desconhecido")
        return IdentidadeAgente.model_validate(dados)

    async def definir_consentimento(self, usuario_id: str, aceito: bool) -> None:
        r = await self._client.post(
            "/agente/consentimento", json={"usuario_id": usuario_id, "aceito": aceito}
        )
        r.raise_for_status()

    async def registrar_pergunta(self, pergunta: PerguntaAgente) -> None:
        r = await self._client.post("/agente/perguntas", json=pergunta.model_dump(mode="json"))
        r.raise_for_status()
