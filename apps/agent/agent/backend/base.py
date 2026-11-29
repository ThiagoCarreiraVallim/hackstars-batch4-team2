"""Contrato entre o agente e o backend da frota (mock hoje, API REST depois)."""

from datetime import date
from typing import Protocol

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
)


class BackendFrota(Protocol):
    # --- consulta ---
    async def pessoa_por_telefone(self, telefone: str) -> Pessoa | None: ...
    async def filial(self, filial_id: str) -> Filial | None: ...
    async def filiais(self) -> list[Filial]: ...
    async def veiculo_do_condutor(self, condutor_id: str) -> Veiculo | None: ...
    async def veiculo_por_placa(self, placa: str) -> Veiculo | None: ...
    async def veiculos_da_filial(self, filial_id: str) -> list[Veiculo]: ...
    async def ultimo_checklist(self, veiculo_id: str) -> Checklist | None: ...
    async def abastecimentos(self, veiculo_id: str, desde: date) -> list[Abastecimento]: ...
    async def chamados(
        self, *, veiculo_id: str | None = None, aberto_por: str | None = None
    ) -> list[Chamado]: ...
    async def multas(
        self, *, veiculo_id: str | None = None, condutor_id: str | None = None
    ) -> list[Multa]: ...
    async def revisoes(self, veiculo_id: str) -> list[Revisao]: ...

    # --- captação (idempotente por id_mensagem) ---
    async def registrar_km(self, novo: NovoRegistroKm) -> RegistroKm: ...
    async def abrir_chamado(self, novo: NovoChamado) -> Chamado: ...
    async def registrar_comprovante(self, novo: NovoComprovante) -> Comprovante: ...
    async def registrar_checklist(self, novo: NovoChecklist) -> Checklist: ...
    async def registrar_utilizacao(self, novo: NovaUtilizacao) -> Utilizacao: ...

    # --- OS do atendimento (aberta em silêncio no início da conversa) ---
    async def abrir_atendimento(self, novo: NovoAtendimento) -> Atendimento: ...
    async def atualizar_atendimento(
        self, atendimento_id: str, mudanca: AtualizacaoAtendimento
    ) -> Atendimento: ...

    # --- cota, postos e regra vigente (404 = None / lista vazia) ---
    async def cota_pessoa(self, pessoa_id: str, mes: str) -> CotaPessoa | None: ...
    async def postos(self, *, produto: str, cidade: str, limite: int = 10) -> list[Posto]: ...
    async def regra_abastecimento_vigente(self, veiculo_id: str) -> RegraAbastecimento | None: ...
    # --- C2: checklist semanal (prazo sexta 17h) e C3: gastos do mês ---
    async def checklists_semana(
        self,
        *,
        filial_id: str | None = None,
        departamento: str | None = None,
        veiculo_id: str | None = None,
    ) -> list[ChecklistSemana]: ...
    async def aprovar_checklist(
        self, checklist_id: str, aprovacao: AprovacaoChecklist
    ) -> ChecklistAprovado: ...  # 409 da API = JaAprovado
    async def gastos_mes(
        self, *, mes: str, filial_id: str | None, departamento: str | None = None
    ) -> list[GastoCategoria] | None: ...  # None = C3 indisponível

    # --- quem fala com o agente: usuário do sistema, consentimento LGPD e auditoria (#100) ---
    async def identidade(self, telefone: str) -> IdentidadeAgente: ...
    async def definir_consentimento(self, usuario_id: str, aceito: bool) -> None: ...
    async def registrar_pergunta(self, pergunta: PerguntaAgente) -> None: ...


class JaAprovado(Exception):
    """O checklist não está mais em aprovação (aprovado por outro gestor ou automático)."""
