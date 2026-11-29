"""Dados do cenário da avaliação: SIMULADOS, montados a partir do cenário da demo do seed
(`packages/db/src/seed-cenario.ts` e `seed-checklist-semanal.ts`): as mesmas filiais, placas,
condutores, CPFs e telefones fictícios. Valores em centavos, como no `/mcp`.

Hoje do cenário: sábado, 28/11/2026, em Cuiabá (o mesmo `HOJE` dos testes do agente).
Toda linha tem filial e setor: o cenário aplica o C4 (filial e setores) como a API.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

HOJE = date(2026, 11, 28)
AGORA_ISO = "2026-11-28T12:00:00-04:00"
MESES = ("2026-09", "2026-10", "2026-11")


def _uuid(prefixo: str, n: int) -> str:
    """Mesmo formato dos ids fixos do seed (versão 4, variante 8)."""
    return f"{prefixo.ljust(8, '0')}-0000-4000-8000-{n:012d}"


EMPRESA = {"id": _uuid("7e", 1), "nome": "Amazônia Máquinas", "codigo": "AMAZ"}


@dataclass(frozen=True)
class Filial:
    id: str
    cidade: str

    @property
    def nome(self) -> str:
        return f"Amazônia Máquinas {self.cidade}"


SINOP = Filial(_uuid("7a", 1), "Sinop")
SORRISO = Filial(_uuid("7a", 2), "Sorriso")
LUCAS = Filial(_uuid("7a", 3), "Lucas do Rio Verde")
FILIAIS = (SINOP, SORRISO, LUCAS)

SETORES = {
    "Serviços": _uuid("7d", 1),
    "Comercial": _uuid("7d", 2),
    "Peças": _uuid("7d", 3),
    "Administrativo": _uuid("7d", 4),
}
SERVICOS = SETORES["Serviços"]


@dataclass(frozen=True)
class Pessoa:
    nome: str
    cpf: str
    cnh: str
    cnh_validade: str
    telefone: str  # 55 + DDD + número


# fmt: off
PESSOAS = {
    "joao": Pessoa("João Pereira da Silva", "52998224725", "04512345678", "2026-12-10", "5566999990001"),
    "maria": Pessoa("Maria Aparecida Souza", "11144477735", "07788990011", "2029-03-22", "5566999990002"),
    "carlos": Pessoa("Carlos Eduardo Lima", "12345678909", "03322114455", "2027-07-01", "5566999990003"),
    "thiago": Pessoa("Thiago Vallim", "16899535009", "06677889900", "2030-08-15", "5566999990004"),
    "ana": Pessoa("Ana Beatriz Rocha", "98765432100", "05566778899", "2028-01-15", "5566999990010"),
    "lucas": Pessoa("Lucas Mendes", "39053344705", "09988776655", "2029-05-30", "5566999990099"),
}


@dataclass(frozen=True)
class Veiculo:
    n: int
    placa: str
    marca: str
    modelo: str
    ano: int
    filial: Filial
    condutor: str | None
    situacao: str
    km: int
    cartao: str = "liberado"
    cartao_motivo: str | None = None
    semana: str = "entregue"  # status do checklist semanal
    ultimo_checklist: str | None = None
    setor: str = SERVICOS
    # ficha: km no mês, km/dia, km/L, gasto do mês (centavos), abastecimentos do mês
    km_mes: int = 0
    km_dia: float | None = None
    consumo: float | None = None
    gasto_mes: int = 0
    abastecimentos_mes: int = 0
    revisao_falta_km: int = 0
    revisao_data: str | None = None
    crlv: str = "em_dia"
    crlv_vencimento: str | None = None
    aprovacao_ate: str | None = None
    checklist_id: str | None = None
    extras: dict = field(default_factory=dict)

    @property
    def id(self) -> str:
        return _uuid("c1" if self.n < 50 else "c5", self.n)


CHECKLIST_VENCIDO = "checklist semanal vencido"
VEICULOS = (
    Veiculo(1, "RQX1A23", "Toyota", "Hilux", 2024, SINOP, "joao", "ativo", 48_210,
            ultimo_checklist="2026-11-25", km_mes=1_700, km_dia=60.7, consumo=9.8,
            gasto_mes=158_337, abastecimentos_mes=4, revisao_falta_km=1_790,
            revisao_data="2026-12-15", crlv_vencimento="2027-03-31"),
    Veiculo(2, "SBR2C34", "Fiat", "Strada", 2023, SORRISO, "maria", "ativo", 31_780,
            cartao="bloqueado", cartao_motivo=CHECKLIST_VENCIDO, semana="bloqueado",
            ultimo_checklist="2026-11-12", km_mes=1_020, km_dia=36.4, consumo=11.2,
            gasto_mes=59_810, abastecimentos_mes=2, revisao_falta_km=8_220,
            revisao_data="2027-02-10", crlv="vence_em_breve", crlv_vencimento="2026-12-20"),
    Veiculo(3, "QBF3D45", "Chevrolet", "S10", 2019, SINOP, "carlos", "manutencao", 152_300,
            semana="pendente", ultimo_checklist="2026-11-18", km_mes=655, km_dia=23.4,
            consumo=8.1, gasto_mes=41_230, abastecimentos_mes=1, revisao_falta_km=-2_300,
            crlv_vencimento="2027-05-31"),
    Veiculo(4, "RLV4E56", "Fiat", "Toro", 2025, LUCAS, None, "ativo", 12_050,
            ultimo_checklist="2026-11-26", km_mes=1_810, km_dia=64.6, consumo=10.4,
            gasto_mes=96_120, abastecimentos_mes=3, revisao_falta_km=7_950,
            crlv_vencimento="2027-09-30"),
    Veiculo(5, "RQP3E45", "Volkswagen", "Polo", 2024, SINOP, "thiago", "ativo", 18_240,
            ultimo_checklist="2026-11-24", km_mes=362, km_dia=12.9, consumo=12.6,
            gasto_mes=24_100, abastecimentos_mes=1, revisao_falta_km=1_760,
            crlv_vencimento="2027-04-30"),
    Veiculo(6, "SBU5F67", "Fiat", "Uno", 2021, SORRISO, None, "ativo", 88_410,
            ultimo_checklist="2026-11-23", km_mes=905, km_dia=32.3, consumo=12.1,
            gasto_mes=44_910, abastecimentos_mes=2, revisao_falta_km=1_590,
            crlv_vencimento="2027-01-31"),
    Veiculo(7, "RLO6G78", "Renault", "Oroch", 2024, LUCAS, None, "ativo", 22_730,
            semana="pendente", ultimo_checklist="2026-11-17", km_mes=302, km_dia=10.8,
            consumo=10.9, gasto_mes=15_870, abastecimentos_mes=1, revisao_falta_km=7_270,
            crlv_vencimento="2027-06-30"),
    # checklist semanal (seed-checklist-semanal.ts): um veículo em cada status, em Sinop
    Veiculo(51, "CKS0A01", "Fiat", "Strada", 2024, SINOP, "thiago", "ativo", 20_000,
            ultimo_checklist="2026-11-27", km_mes=410, km_dia=14.6, consumo=11.5,
            gasto_mes=19_870, abastecimentos_mes=1, revisao_falta_km=5_000),
    Veiculo(52, "CKS0B02", "Volkswagen", "Saveiro", 2024, SINOP, "carlos", "ativo", 25_000,
            semana="pendente", ultimo_checklist="2026-11-20", km_mes=380, km_dia=13.6,
            consumo=11.1, gasto_mes=18_220, abastecimentos_mes=1, revisao_falta_km=5_000),
    Veiculo(53, "CKS0C03", "Chevrolet", "Montana", 2024, SINOP, "joao", "ativo", 30_000,
            cartao="bloqueado", cartao_motivo=CHECKLIST_VENCIDO, semana="bloqueado",
            ultimo_checklist="2026-11-13", km_mes=95, km_dia=3.4, consumo=10.8,
            revisao_falta_km=10_000),
    Veiculo(54, "CKS0D04", "Fiat", "Fiorino", 2024, SINOP, "thiago", "ativo", 35_000,
            cartao="bloqueado", cartao_motivo=CHECKLIST_VENCIDO, semana="em_aprovacao",
            ultimo_checklist="2026-11-28", aprovacao_ate="2026-11-28T12:05:00-04:00",
            checklist_id=_uuid("c6", 4), km_mes=250, km_dia=8.9, consumo=10.2,
            gasto_mes=12_480, abastecimentos_mes=1, revisao_falta_km=5_000),
)

# gastos (centavos) por (cidade da filial, mês): combustível por tipo = (centavos, litros)
GASTOS: dict[tuple[str, str], dict] = {
    ("Sinop", "2026-09"): {"diesel": (1_102_340, 1_810.2), "gasolina": (284_310, 452.7),
                           "etanol": (91_250, 219.9), "manutencao": 843_000, "locacao": 1_467_000},
    ("Sinop", "2026-10"): {"diesel": (1_234_567, 2_015.6), "gasolina": (301_220, 478.1),
                           "etanol": (88_940, 213.8), "manutencao": 612_450, "locacao": 1_467_000},
    ("Sinop", "2026-11"): {"diesel": (987_650, 1_603.3), "gasolina": (265_400, 420.9),
                           "etanol": (79_830, 190.6), "manutencao": 455_900, "locacao": 1_467_000},
    ("Sorriso", "2026-09"): {"gasolina": (402_150, 640.4), "etanol": (120_330, 288.6),
                             "manutencao": 210_000, "locacao": 489_000},
    ("Sorriso", "2026-10"): {"gasolina": (433_870, 690.2), "etanol": (131_420, 315.2),
                             "manutencao": 187_650, "locacao": 489_000},
    ("Sorriso", "2026-11"): {"gasolina": (398_760, 633.4), "etanol": (118_200, 283.1),
                             "manutencao": 95_400, "locacao": 489_000},
    ("Lucas do Rio Verde", "2026-09"): {"diesel": (512_330, 835.4), "gasolina": (176_540, 281.0),
                                        "manutencao": 120_000, "locacao": 978_000},
    ("Lucas do Rio Verde", "2026-10"): {"diesel": (876_543, 1_428.0), "gasolina": (190_210, 302.7),
                                        "manutencao": 334_780, "locacao": 978_000},
    ("Lucas do Rio Verde", "2026-11"): {"diesel": (640_120, 1_043.1), "gasolina": (158_900, 252.9),
                                        "manutencao": 98_300, "locacao": 978_000},
}

# bloqueios de abastecimento: (cidade, mês, regra, placa, quantidade)
REGRA_TANQUE = "Litros acima da capacidade do tanque"
REGRA_CHECKLIST = "Checklist semanal vencido"
REGRA_HORARIO = "Fora do horário permitido"
REGRA_COTA = "Cota mensal excedida"
BLOQUEIOS = (
    ("Sinop", "2026-10", REGRA_TANQUE, "RQP3E45", 1),
    ("Sinop", "2026-10", REGRA_HORARIO, "RQX1A23", 2),
    ("Sinop", "2026-10", REGRA_CHECKLIST, "CKS0C03", 3),
    ("Sinop", "2026-11", REGRA_TANQUE, "RQP3E45", 1),
    ("Sinop", "2026-11", REGRA_CHECKLIST, "CKS0C03", 4),
    ("Sinop", "2026-11", REGRA_CHECKLIST, "CKS0D04", 2),
    ("Sinop", "2026-11", REGRA_COTA, "RQX1A23", 1),
    ("Sorriso", "2026-10", REGRA_CHECKLIST, "SBR2C34", 2),
    ("Sorriso", "2026-11", REGRA_CHECKLIST, "SBR2C34", 5),
    ("Sorriso", "2026-11", REGRA_HORARIO, "SBU5F67", 1),
    ("Lucas do Rio Verde", "2026-10", REGRA_HORARIO, "RLO6G78", 1),
    ("Lucas do Rio Verde", "2026-11", REGRA_COTA, "RLV4E56", 2),
)

# economia de combustível: % conservador e máximo sobre o gasto, e cobertura (com ref., total)
ECONOMIA = {
    "Sinop": (3.8, 7.9, (42, 45)),
    "Sorriso": (5.2, 9.6, (18, 20)),
    "Lucas do Rio Verde": (2.9, 6.1, (21, 24)),
}

# Nota da Frota: pontos de (checklists em dia 30, chamados no prazo 30, cadastros 20,
# chamados com responsável 20) por (cidade, mês)
COMPONENTES_NOTA = (
    ("Checklists em dia", 30),
    ("Chamados no prazo", 30),
    ("Cadastros completos", 20),
    ("Chamados com responsável", 20),
)
NOTAS = {
    ("Sinop", "2026-09"): (23.0, 22.5, 18.0, 15.0),
    ("Sinop", "2026-10"): (24.5, 21.0, 18.0, 15.0),
    ("Sinop", "2026-11"): (22.0, 24.0, 18.0, 16.0),
    ("Sorriso", "2026-09"): (19.5, 20.0, 16.0, 12.0),
    ("Sorriso", "2026-10"): (18.0, 20.0, 16.0, 12.0),
    ("Sorriso", "2026-11"): (15.0, 21.0, 16.0, 12.0),
    ("Lucas do Rio Verde", "2026-09"): (27.5, 26.0, 19.0, 18.0),
    ("Lucas do Rio Verde", "2026-10"): (28.5, 27.0, 19.0, 18.0),
    ("Lucas do Rio Verde", "2026-11"): (27.0, 26.5, 19.0, 18.0),
}

# metas (% da meta): combustível, manutenção, custo/km, checklists em dia; meta de checklists
META_CHECKLISTS = 95.0
METAS = {
    ("Sinop", "2026-09"): (101.2, 118.0, 100.4, 85.0),
    ("Sinop", "2026-10"): (112.4, 87.5, 104.2, 82.0),
    ("Sinop", "2026-11"): (96.3, 65.1, 98.7, 88.0),
    ("Sorriso", "2026-09"): (84.0, 99.5, 97.0, 72.0),
    ("Sorriso", "2026-10"): (91.0, 134.0, 101.5, 70.0),
    ("Sorriso", "2026-11"): (88.2, 68.0, 95.0, 66.0),
    ("Lucas do Rio Verde", "2026-09"): (70.1, 40.0, 88.0, 95.0),
    ("Lucas do Rio Verde", "2026-10"): (104.9, 99.0, 97.3, 96.0),
    ("Lucas do Rio Verde", "2026-11"): (77.0, 28.1, 90.2, 97.0),
}
# excesso sobre a meta (centavos) por (cidade, mês), para o ranking
EXCESSO_META = {
    ("Sinop", "2026-09"): 98_120,
    ("Sinop", "2026-10"): 135_420,
    ("Sinop", "2026-11"): 0,
    ("Sorriso", "2026-09"): 0,
    ("Sorriso", "2026-10"): 98_300,
    ("Sorriso", "2026-11"): 0,
    ("Lucas do Rio Verde", "2026-09"): 0,
    ("Lucas do Rio Verde", "2026-10"): 41_250,
    ("Lucas do Rio Verde", "2026-11"): 0,
}

# chamados: (protocolo, placa, categoria, etapa, atrasado, aberto em)
CHAMADOS = (
    ("CH-2026-0138", "QBF3D45", "Mecânica", "novo", True, "2026-11-18"),
    ("CH-2026-0141", "RQX1A23", "Mecânica", "em_tratamento", False, "2026-11-20"),
    ("CH-2026-0150", "RQP3E45", "Pneus", "novo", False, "2026-11-26"),
    ("CH-2026-0120", "CKS0A01", "Elétrica", "resolvido", False, "2026-11-04"),
    ("CH-2026-0144", "SBR2C34", "Pneus", "em_tratamento", True, "2026-11-12"),
    ("CH-2026-0131", "SBU5F67", "Funilaria", "resolvido", False, "2026-11-06"),
    ("CH-2026-0147", "RLV4E56", "Mecânica", "novo", False, "2026-11-24"),
)

# abastecimentos: placa -> [(dia/hora ISO, posto, cidade, combustível, litros, centavos, km,
# status, motivo)], do mais novo para o mais antigo
ABASTECIMENTOS = {
    "RQX1A23": [
        ("2026-11-26T07:15:00-04:00", "Auto Posto Sinop Norte", "Sinop", "diesel_s10", 61.2, 40_147, 48_150, "aprovado", None),
        ("2026-11-19T18:40:00-04:00", "Posto Ipiranga BR-163", "Sorriso", "diesel_s10", 60.5, 39_930, 47_705, "aprovado", None),
        ("2026-11-11T12:05:00-04:00", "Posto Trevo", "Sinop", "diesel_s10", 58.0, 37_700, 47_120, "aprovado", None),
        ("2026-11-03T17:20:00-04:00", "Posto Trevo", "Sinop", "diesel_s10", 62.4, 40_560, 46_510, "aprovado", None),
        ("2026-10-23T08:02:00-04:00", "Posto Trevo", "Sinop", "diesel_s10", 59.1, 38_356, 45_890, "aprovado", None),
    ],
    "RQP3E45": [
        ("2026-11-28T08:12:00-04:00", "Auto Posto Sinop Norte", "Sinop", "gasolina", 60.0, 37_740, 18_240, "recusado", "Litros acima da capacidade do tanque (52 L)"),
        ("2026-11-20T16:45:00-04:00", "Posto Trevo", "Sinop", "gasolina", 38.5, 24_100, 17_960, "aprovado", None),
        ("2026-10-14T11:30:00-04:00", "Posto Trevo", "Sinop", "gasolina", 41.0, 25_830, 17_610, "aprovado", None),
    ],
    "SBR2C34": [
        ("2026-11-27T07:30:00-04:00", "Posto Sorriso Centro", "Sorriso", "gasolina", 0.0, 0, 31_780, "recusado", "Checklist semanal vencido"),
        ("2026-11-16T09:10:00-04:00", "Posto Sorriso Centro", "Sorriso", "gasolina", 45.0, 29_250, 31_400, "aprovado", None),
        ("2026-11-05T17:55:00-04:00", "Posto Sorriso Centro", "Sorriso", "etanol", 47.3, 30_560, 30_980, "aprovado", None),
    ],
    "QBF3D45": [
        ("2026-11-09T10:20:00-04:00", "Posto Trevo", "Sinop", "diesel_s10", 63.4, 41_230, 151_950, "aprovado", None),
        ("2026-10-08T09:05:00-04:00", "Auto Posto Sinop Norte", "Sinop", "diesel_s10", 64.0, 41_600, 151_310, "aprovado", None),
    ],
}

# preços da rede (centavos por litro): (cidade/UF, produto, postos, menor, média, maior,
# mais barato, coleta)
PRECOS = (
    ("Sinop/MT", "gasolina", 4, 619, 631, 645, "Posto Trevo", "2026-11-27"),
    ("Sinop/MT", "etanol", 4, 409, 421, 435, "Posto Trevo", "2026-11-27"),
    ("Sinop/MT", "diesel_s10", 3, 589, 603, 619, "Auto Posto Sinop Norte", "2026-11-27"),
    ("Sorriso/MT", "gasolina", 3, 625, 638, 652, "Posto Sorriso Centro", "2026-11-27"),
    ("Sorriso/MT", "etanol", 3, 415, 428, 441, "Posto Sorriso Centro", "2026-11-27"),
    ("Sorriso/MT", "diesel_s10", 2, 597, 606, 615, "Posto Ipiranga BR-163", "2026-11-27"),
    ("Lucas do Rio Verde/MT", "gasolina", 2, 629, 640, 651, "Posto Lucas Diesel", "2026-11-26"),
    ("Lucas do Rio Verde/MT", "diesel_s10", 2, 595, 607, 619, "Posto Lucas Diesel", "2026-11-26"),
)

# conciliação de km por mês: placa -> (km abastecimentos, rastreador, faturado, maior desvio %)
CONCILIACAO = {
    "2026-11": {
        "RQX1A23": (1_640, 1_702, 1_700, 3.6),
        "QBF3D45": (400, 655, 400, 38.9),
        "RQP3E45": (350, 362, None, 3.3),
        "SBR2C34": (760, 1_020, 1_015, 25.5),
        "SBU5F67": (900, 905, 900, 0.6),
        "RLV4E56": (1_500, 1_810, 1_800, 17.1),
        "RLO6G78": (300, 302, 300, 0.7),
    },
    "2026-10": {
        "RQX1A23": (1_910, 1_955, 1_950, 2.3),
        "QBF3D45": (820, 1_190, 830, 31.1),
        "RQP3E45": (410, 418, None, 1.9),
        "SBR2C34": (980, 1_002, 1_000, 2.2),
        "SBU5F67": (1_050, 1_064, 1_060, 1.3),
        "RLV4E56": (1_700, 1_712, 1_710, 0.7),
        "RLO6G78": (420, 431, 430, 2.6),
    },
}
TOLERANCIA_KM = 10.0

# fechamento: (cidade, mês) -> (situação, pendências)
FECHAMENTOS = {
    ("Sinop", "2026-10"): ("pronto", 0),
    ("Sorriso", "2026-10"): ("em_revisao", 2),
    ("Lucas do Rio Verde", "2026-10"): ("assinado", 0),
    ("Sinop", "2026-09"): ("enviado", 0),
    ("Sorriso", "2026-09"): ("enviado", 0),
    ("Lucas do Rio Verde", "2026-09"): ("enviado", 0),
}
# fmt: on
