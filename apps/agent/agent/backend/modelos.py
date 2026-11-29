"""Modelos da frota vistos pelo agente (espelham packages/domain/src/schemas.ts).

Validados com pydantic na borda (R7): tudo que vem do backend passa por aqui.
"""

import re
from datetime import date, datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator

# Os 4 níveis de acesso (#127): Operacional, Gestor de departamento, Gestor de frota e Diretoria.
# admin_ti, financeiro e prestador deixaram de existir (a migração do banco levou quem os tinha).
Papel = Literal["condutor", "gestor_filial", "gestao_frota", "diretoria"]
ContratoTipo = Literal["proprio", "localiza", "transamerica", "locacao_americas"]
VeiculoSituacao = Literal["ativo", "manutencao", "bloqueado", "inativo", "sinistrado"]
ChamadoStatus = Literal[
    "aberto", "em_andamento", "aguardando", "resolvido", "cancelado", "novo", "em_tratamento"
]
Prioridade = Literal["baixa", "media", "alta", "critica"]
MultaStatus = Literal["recebida", "condutor_identificado", "em_recurso", "paga", "cancelada"]
CartaoStatus = Literal["liberado", "bloqueado"]
Origem = Literal["whatsapp", "formulario", "web", "pwa", "prime", "importacao", "sistema"]
AtendimentoSituacao = Literal["aberto", "em_andamento", "encaminhado", "resolvido"]
NivelCombustivel = Literal["R", "1/4", "1/2", "3/4", "C"]

PLACA_REGEX = re.compile(r"^[A-Z]{3}\d[A-Z\d]\d{2}$")


def normalizar_placa(placa: str) -> str:
    """'abc-1d23' -> 'ABC1D23' (igual ao normalizarPlaca do domain)."""
    return re.sub(r"[\s-]", "", placa).upper()


def placa_valida(placa: str) -> bool:
    return bool(PLACA_REGEX.match(normalizar_placa(placa)))


class Filial(BaseModel):
    id: str
    nome: str
    cidade: str
    uf: str = "MT"
    simulado: bool = False


class Pessoa(BaseModel):
    """Condutor ou gestor. CPF e CNH são dados pessoais: nunca saem sem máscara."""

    id: str
    nome: str
    telefone: str
    papel: Papel
    filial_id: str
    # a API devolve mascarado (***.982.247-**, *******5678); o mock, os dígitos simulados
    cpf: str | None = Field(default=None, pattern=r"^[\d*.\-]{11,14}$")  # null = sem CPF
    cnh: str | None = Field(default=None, pattern=r"^[\d*]{11}$")
    cnh_validade: date | None = None
    ativo: bool = True
    simulado: bool = False
    departamento_ids: list[str] | None = None  # C4; None = sem restrição

    @property
    def gestor(self) -> bool:
        return self.papel in ("gestor_filial", "gestao_frota")

    @property
    def modo_gestor(self) -> bool:
        """Modo gestor no WhatsApp (#40); a diretoria vê, mas não aprova."""
        return self.papel in ("gestor_filial", "gestao_frota", "diretoria")

    @property
    def trata_chamados(self) -> bool:
        """Matriz do #127: chamados são dos dois gestores; a diretoria não vê."""
        return self.papel in ("gestor_filial", "gestao_frota")


class CartaoPrime(BaseModel):
    final: str
    status: CartaoStatus
    motivo: str | None = None


class Veiculo(BaseModel):
    id: str
    placa: str
    marca: str
    modelo: str
    ano: int | None = None  # o Prime às vezes não informa (INDISPONIVEL)
    filial_id: str
    condutor_id: str | None = None
    contrato: ContratoTipo | None = None  # null = sem contrato cadastrado
    situacao: VeiculoSituacao
    km_atual: int = Field(ge=0)
    capacidade_tanque_l: float | None = Field(default=None, gt=0)
    combustivel: str | None = None  # gasolina, etanol, diesel ou flex
    cartao: CartaoPrime | None = None
    simulado: bool = False
    # saldo do cartão no Prime (definido no fim do arquivo)
    prime: "PrimeVeiculo | None" = None
    departamento_id: str | None = None

    @field_validator("placa")
    @classmethod
    def _placa(cls, v: str) -> str:
        v = normalizar_placa(v)
        if not PLACA_REGEX.match(v):
            raise ValueError("placa inválida")
        return v


class Checklist(BaseModel):
    id: str
    veiculo_id: str
    condutor_id: str
    realizado_em: datetime
    km: int = Field(ge=0)
    itens_nok: list[str] = []
    prazo_situacao: str | None = None  # C2: no_prazo, em_aprovacao, aprovado_gestor...
    aprovacao_ate: datetime | None = None


class Abastecimento(BaseModel):
    id: str
    veiculo_id: str
    data: datetime
    posto: str
    cidade: str | None = None
    litros: float = Field(gt=0)
    valor: float = Field(ge=0)
    km: int | None = Field(default=None, ge=0)
    combustivel: str = "diesel"
    # transação negada pelo Prime (ex.: litros acima do tanque); não entra em totais nem consumo
    status: Literal["aprovado", "recusado"] = "aprovado"
    motivo_recusa: str | None = None
    # o que o Prime devolveu na recusa: código da regra e o texto exato da maquininha
    codigo_bloqueio: str | None = None
    mensagem_prime: str | None = None


class Chamado(BaseModel):
    id: str
    veiculo_id: str | None = None
    aberto_por: str
    canal: Origem
    categoria: str
    prioridade: Prioridade
    status: ChamadoStatus
    descricao: str
    aberto_em: datetime
    responsavel: str | None = None
    id_mensagem: str | None = None
    tem_foto: bool = False
    sla_horas: int | None = None
    prazo_em: datetime | None = None


class Multa(BaseModel):
    id: str
    veiculo_id: str
    condutor_id: str | None = None
    data_infracao: datetime
    descricao: str
    valor: float = Field(ge=0)
    prazo_recurso: date | None = None
    status: MultaStatus


class Revisao(BaseModel):
    id: str
    veiculo_id: str
    descricao: str
    km_previsto: int | None = None
    data_prevista: date | None = None
    realizada: bool = False


class Foto(BaseModel):
    """Foto recebida pelo WhatsApp. R5: guarda o SHA-256 do arquivo original."""

    mimetype: str = "image/jpeg"
    base64: str
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")


# --- gravações (sempre com origem e id_mensagem para idempotência) ---


class NovoRegistroKm(BaseModel):
    veiculo_id: str
    condutor_id: str
    km: int = Field(ge=0)
    fonte: Literal["texto", "foto"] = "texto"
    foto: Foto | None = None
    origem: Origem = "whatsapp"
    id_mensagem: str
    atendimento_id: str | None = None


class RegistroKm(NovoRegistroKm):
    id: str
    registrado_em: datetime


class NovoChamado(BaseModel):
    veiculo_id: str | None
    aberto_por: str
    categoria: str = Field(min_length=1)
    prioridade: Prioridade = "media"
    descricao: str = Field(min_length=1)
    foto: Foto | None = None  # obrigatória quando origem = "whatsapp"
    origem: Origem = "whatsapp"
    id_mensagem: str
    atendimento_id: str | None = None

    @model_validator(mode="after")
    def _foto_no_whatsapp(self) -> "NovoChamado":
        if self.origem == "whatsapp" and self.foto is None:
            raise ValueError("chamado aberto pelo WhatsApp precisa de foto")
        return self


class NovoChecklist(BaseModel):
    """Checklist semanal (Parte A) pelo WhatsApp. Libera na hora (decisão do cliente)."""

    veiculo_id: str
    condutor_id: str
    km: int | None = Field(default=None, ge=0)
    itens_nok: list[str] = []
    observacoes: str | None = None
    fotos: list[Foto] = []
    origem: Origem = "whatsapp"
    id_mensagem: str
    atendimento_id: str | None = None


class NovaUtilizacao(BaseModel):
    """Parte B do checklist: "peguei" (saída) e "devolvi" (retorno)."""

    veiculo_id: str
    condutor_id: str
    tipo: Literal["saida", "retorno"]
    km: int = Field(ge=0)
    combustivel: NivelCombustivel
    itinerario: str | None = None
    finalidade: str | None = None
    passageiros: int | None = Field(default=None, ge=0, le=8)
    origem: Origem = "whatsapp"
    id_mensagem: str
    atendimento_id: str | None = None


class Utilizacao(NovaUtilizacao):
    id: str
    registrado_em: datetime


class NovoAtendimento(BaseModel):
    """OS do atendimento: aberta em silêncio na 1ª mensagem da conversa."""

    pessoa_id: str
    veiculo_id: str | None = None
    canal: Origem = "whatsapp"
    id_mensagem: str


class Atendimento(BaseModel):
    id: str
    codigo: str  # ex. OS-20261128-0001; só é dito à pessoa se ela perguntar
    pessoa_id: str
    veiculo_id: str | None = None
    canal: Origem = "whatsapp"
    situacao: AtendimentoSituacao = "aberto"
    assunto: str | None = None
    categoria: str | None = None
    prioridade: Prioridade = "media"
    resumo: str | None = None
    aberto_em: datetime
    atualizado_em: datetime | None = None
    id_mensagem: str | None = None


class AtualizacaoAtendimento(BaseModel):
    assunto: str | None = None
    categoria: str | None = None
    prioridade: Prioridade | None = None
    resumo: str | None = None
    situacao: AtendimentoSituacao | None = None


class NovoComprovante(BaseModel):
    veiculo_id: str
    condutor_id: str
    observacao: str = Field(min_length=1)
    litros: float | None = Field(default=None, gt=0)
    valor: float | None = Field(default=None, ge=0)
    km: int | None = Field(default=None, ge=0)
    foto: Foto | None = None
    origem: Origem = "whatsapp"
    id_mensagem: str
    atendimento_id: str | None = None


class Comprovante(NovoComprovante):
    id: str
    registrado_em: datetime


# --- cota de combustível, postos da rede do Prime e regra de abastecimento vigente ---


class PrimeVeiculo(BaseModel):
    """Bloco `prime` de GET /veiculos: saldo do cartão em R$ (contratado 0 = sem limite)."""

    saldo_contratado: float | None = None
    saldo_restante: float | None = None
    atualizado_em: datetime | None = None


Veiculo.model_rebuild()


class CotaPessoa(BaseModel):
    """GET /pessoas/{id}/cota-combustivel: cota pessoal (litros/mês, Cuiabá)."""

    pessoa_id: str
    mes: str
    cota_litros_mes: float | None = None
    consumido_litros: float = 0
    restante_litros: float | None = None
    percentual_usado: float | None = None
    situacao: Literal["sem_cota", "ok", "atencao", "esgotada"]
    abastecimentos: int = 0


ProdutoPosto = Literal["gasolina", "etanol", "diesel", "diesel_s10"]


class PrecoPosto(BaseModel):
    produto: ProdutoPosto
    preco: float = Field(gt=0)
    atualizado_em: datetime


class Posto(BaseModel):
    """Posto da rede do Prime (empresa: endereço sai como veio) com o último preço."""

    id: str
    nome: str
    endereco: str | None = None
    bairro: str | None = None
    cidade: str | None = None
    uf: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    horario_funcionamento: str | None = None
    precos: list[PrecoPosto] = []

    def preco(self, produto: str) -> PrecoPosto | None:
        return next((p for p in self.precos if p.produto == produto), None)


class FaixaKmL(BaseModel):
    min: float
    max: float


class RegraAbastecimento(BaseModel):
    """GET /regras-abastecimento/vigente?veiculo_id= (F14)."""

    hora_inicio: str
    hora_fim: str
    intervalo_minimo_min: int = Field(ge=0)
    max_por_dia: int = Field(ge=1)
    faixas_km_l: dict[str, FaixaKmL] = {}


# --- C2: checklist semanal; C3: gastos do mês ---


class UsuarioVeiculo(BaseModel):
    pessoa_id: str
    nome: str


class ChecklistSemana(BaseModel):
    """Linha do GET /checklists/semana: o status do C2 vem calculado pela API."""

    veiculo_id: str
    placa: str
    modelo: str
    departamento: str | None = None
    usuarios: list[UsuarioVeiculo] = []
    status: Literal["entregue", "pendente", "vence_24h", "em_aprovacao", "bloqueado"]
    prazo: AwareDatetime
    ultimo_checklist_em: AwareDatetime | None = None
    aprovacao_ate: AwareDatetime | None = None
    checklist_id: str | None = None
    fotos_refazer: list[str] = []


class AprovacaoChecklist(BaseModel):
    pessoa_id: str
    origem: Origem = "whatsapp"
    id_mensagem: str


class ChecklistAprovado(BaseModel):
    id: str
    veiculo_id: str
    placa: str
    prazo_situacao: str
    aprovado_em: datetime | None = None


class GastoCategoria(BaseModel):
    categoria: str
    valor: float


# --- identidade de quem fala com o agente (#100) ---
TipoIdentidade = Literal["usuario", "condutor", "desconhecido"]


class IdentidadeAgente(BaseModel):
    """GET /agente/identidade: usuário do sistema (gestor, diretoria, financeiro, TI),
    condutor, os dois (usuario com condutor_id) ou desconhecido."""

    tipo: TipoIdentidade
    usuario_id: str | None = None
    condutor_id: str | None = None
    papeis: list[str] = Field(default_factory=list)
    nome_curto: str | None = None
    consentimento: bool = False  # LGPD: o usuário respondeu SIM ao termo do agente


class PerguntaAgente(BaseModel):
    """POST /agente/perguntas (audit_log `agente.pergunta`): nunca leva o texto."""

    usuario_id: str
    tamanho: int = Field(ge=0)
    ferramentas: list[str] = Field(default_factory=list)
    canal: Literal["whatsapp", "web"] = "whatsapp"
