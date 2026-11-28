"""As 6 regras de bloqueio do Prime (Manual de Bloqueios da Amazônia Máquinas), puras.

Sem I/O: recebem o veículo, a tentativa e o histórico e devolvem o que barra (ou barraria)
o abastecimento, com o número que causou e o que fazer. Os valores são o PADRÃO confirmado
pelo cliente em 28/11 (docs/CONHECIMENTO-CLIENTE.md); o gestor edita na plataforma (F14).
"""

from __future__ import annotations

import math
import unicodedata
from dataclasses import dataclass, field
from datetime import datetime, time, timedelta
from typing import Literal

CodigoBloqueio = Literal[
    "media_km", "capacidade_tanque", "horario", "intervalo", "km_incorreto", "quantidade_dia"
]

# texto exato que aparece na maquininha / tela do caixa
MENSAGEM_PRIME: dict[str, str] = {
    "media_km": "MÉDIA/KM VEÍCULO FORA DE RESTRIÇÃO",
    "capacidade_tanque": "CAPACIDADE DE TANQUE EXCEDIDA",
    "horario": "PERÍODO/DATA/HORA RESTRITOS",
    "intervalo": "TEMPO DE INTERVALO DO CONDUTOR EXCEDIDO",
    "km_incorreto": "KM INCORRETO",
    "quantidade_dia": "QUANTIDADE DE ABASTECIMENTOS EXCEDIDA",
}

# palavras que identificam cada bloqueio num texto livre (mensagem da API ou do condutor)
_PISTAS: list[tuple[str, tuple[str, ...]]] = [
    ("media_km", ("media", "restricao", "km/l")),
    ("capacidade_tanque", ("capacidade", "tanque")),
    ("horario", ("periodo", "hora restrit", "horario")),
    ("intervalo", ("intervalo",)),
    ("quantidade_dia", ("quantidade",)),
    ("km_incorreto", ("km incorreto", "km invalido", "hodometro")),
]


def _normalizar(texto: str) -> str:
    sem = unicodedata.normalize("NFD", texto.casefold())
    return "".join(c for c in sem if not unicodedata.combining(c))


def codigo_do_texto(texto: str | None) -> CodigoBloqueio | None:
    """'MÉDIA/KM VEÍCULO FORA DE RESTRIÇÃO' -> 'media_km'. None se não reconhecer."""
    if not texto:
        return None
    t = _normalizar(texto)
    for codigo, pistas in _PISTAS:
        if any(p in t for p in pistas):
            return codigo  # type: ignore[return-value]
    return None


@dataclass(frozen=True)
class Parametros:
    inicio: time = time(5, 0)
    fim: time = time(21, 0)
    intervalo_min: int = 120
    max_por_dia: int = 3
    faixas_km_l: dict[str, tuple[float, float]] = field(
        default_factory=lambda: {
            "etanol": (6.0, 12.0),
            "gasolina": (9.0, 13.0),
            "diesel": (5.0, 13.0),
        }
    )
    # usado só quando o cadastro do veículo não traz a capacidade
    tanque_por_modelo: dict[str, float] = field(
        default_factory=lambda: {"uno": 48, "polo": 52, "strada": 58, "oroch": 45}
    )

    @classmethod
    def de_janela(cls, janela: str) -> Parametros:
        """'05:00-21:00' -> Parametros com essa janela (o resto padrão)."""
        ini, fim = (time.fromisoformat(p.strip()) for p in janela.split("-", 1))
        return cls(inicio=ini, fim=fim)

    def tanque(self, modelo: str, cadastrado: float | None) -> float | None:
        if cadastrado:
            return cadastrado
        return self.tanque_por_modelo.get(_normalizar(modelo).split()[0])

    def faixa(self, combustivel: str | None) -> tuple[float, float] | None:
        if not combustivel:
            return None
        return self.faixas_km_l.get(_normalizar(combustivel))


PADRAO = Parametros()


@dataclass(frozen=True)
class Anterior:
    """Abastecimento APROVADO anterior (só os aprovados contam para as regras)."""

    quando: datetime
    litros: float
    km: int | None


@dataclass(frozen=True)
class Tentativa:
    quando: datetime  # com fuso (horário de Cuiabá)
    litros: float | None = None
    km: int | None = None
    combustivel: str | None = None


@dataclass(frozen=True)
class Violacao:
    codigo: CodigoBloqueio
    explicacao: str  # com os números que causaram
    o_que_fazer: str
    libera_em: datetime | None = None  # quando resolve sozinho (esperar)
    acionar_frota: bool = False  # só o setor de frotas resolve

    @property
    def mensagem_prime(self) -> str:
        return MENSAGEM_PRIME[self.codigo]


def hora(dt: datetime) -> str:
    return dt.strftime("%H:%M")


def _proxima_abertura(agora: datetime, p: Parametros) -> datetime:
    abre = agora.replace(hour=p.inicio.hour, minute=p.inicio.minute, second=0, microsecond=0)
    return abre if agora < abre else abre + timedelta(days=1)


def faixa_litros(
    km_rodados: int, combustivel: str | None, tanque: float | None, p: Parametros = PADRAO
) -> tuple[int, int] | None:
    """Litros que passam na regra da média para esse km rodado (e cabem no tanque)."""
    faixa = p.faixa(combustivel)
    if faixa is None or km_rodados <= 0:
        return None
    minimo = math.ceil(km_rodados / faixa[1])
    maximo = math.floor(km_rodados / faixa[0])
    if tanque:
        maximo = min(maximo, math.floor(tanque))
    return (minimo, maximo) if minimo <= maximo else None


def ultimo(historico: list[Anterior], antes_de: datetime) -> Anterior | None:
    anteriores = [a for a in historico if a.quando < antes_de]
    return max(anteriores, key=lambda a: a.quando, default=None)


def checar(
    t: Tentativa,
    historico: list[Anterior],
    *,
    modelo: str,
    tanque: float | None,
    p: Parametros = PADRAO,
) -> list[Violacao]:
    """Tudo que barra a tentativa `t`, na ordem do manual mais útil para o condutor."""
    out: list[Violacao] = []
    agora = t.quando
    hora_local = agora.timetz().replace(tzinfo=None)

    if not (p.inicio <= hora_local < p.fim):
        abre = _proxima_abertura(agora, p)
        out.append(
            Violacao(
                "horario",
                f"Agora são {hora(agora)} e o abastecimento só é liberado das "
                f"{hora_local_fmt(p.inicio)} às {hora_local_fmt(p.fim)}.",
                f"Aguardar até as {hora(abre)}. Emergência fora do horário: falar com o setor "
                "de frotas.",
                libera_em=abre,
            )
        )

    ant = ultimo(historico, agora)
    if ant is not None:
        pode = ant.quando + timedelta(minutes=p.intervalo_min)
        if agora < pode:
            out.append(
                Violacao(
                    "intervalo",
                    f"O último abastecimento foi às {hora(ant.quando)} e o intervalo mínimo é de "
                    f"{p.intervalo_min} minutos.",
                    f"Aguardar até as {hora(pode)}.",
                    libera_em=pode,
                )
            )

    hoje = [a for a in historico if a.quando.date() == agora.date() and a.quando < agora]
    if len(hoje) >= p.max_por_dia:
        amanha = datetime.combine(agora.date() + timedelta(days=1), p.inicio, agora.tzinfo)
        out.append(
            Violacao(
                "quantidade_dia",
                f"Já foram {len(hoje)} abastecimentos hoje e o limite é {p.max_por_dia} por dia.",
                "Aguardar a liberação automática no dia seguinte. Se for necessidade da "
                "operação, avisar o setor de frotas.",
                libera_em=amanha,
            )
        )

    if t.litros is not None and tanque and t.litros > tanque:
        out.append(
            Violacao(
                "capacidade_tanque",
                f"Foram informados {fmt_l(t.litros)} e o tanque do {modelo} leva no máximo "
                f"{fmt_l(tanque)}.",
                f"Refazer com até {fmt_l(tanque)} (confira o número que o frentista digitou).",
            )
        )

    km_ant = ant.km if ant else None
    if t.km is not None and km_ant is not None and t.km < km_ant:
        out.append(
            Violacao(
                "km_incorreto",
                f"Foi informado {fmt_km(t.km)}, menor que o do último abastecimento "
                f"({fmt_km(km_ant)}).",
                "Conferir o hodômetro no painel e refazer com o km exato, sem arredondar.",
            )
        )
    elif t.km is not None and km_ant is not None and t.litros:
        rodado = t.km - km_ant
        faixa = p.faixa(t.combustivel)
        media = rodado / t.litros
        if faixa and not (faixa[0] <= media <= faixa[1]):
            litros_ok = faixa_litros(rodado, t.combustivel, tanque, p)
            dica = (
                f" Para {fmt_km(rodado)} rodados, passa com {litros_ok[0]} a {litros_ok[1]} L."
                if litros_ok
                else ""
            )
            out.append(
                Violacao(
                    "media_km",
                    f"Desde o último abastecimento ({fmt_km(km_ant)}) foram {fmt_km(rodado)} com "
                    f"{fmt_l(t.litros)}: média de {media:.1f} km/l. Para {t.combustivel} o "
                    f"permitido é {faixa[0]:g} a {faixa[1]:g} km/l.",
                    f"Conferir o km do painel e os litros digitados e refazer.{dica} Se o km "
                    "estiver certo e continuar travando, o setor de frotas libera.",
                    acionar_frota=True,
                )
            )
    return out


def hora_local_fmt(t: time) -> str:
    return t.strftime("%H:%M")


def fmt_l(litros: float) -> str:
    return f"{litros:g} L".replace(".", ",")


def fmt_km(km: int) -> str:
    return f"{km:,}".replace(",", ".") + " km"


@dataclass(frozen=True)
class SetorFrota:
    """Setor de frotas: para onde o atendimento é encaminhado quando só ele resolve."""

    contato: str = ""  # telefone do setor (vem do .env, não do repositório)
    turnos: tuple[tuple[time, time], ...] = ((time(7, 0), time(11, 30)), (time(13, 0), time(17, 0)))

    @classmethod
    def de_texto(cls, contato: str, horario: str) -> SetorFrota:
        """horario: '07:00-11:30,13:00-17:00' (seg a sex)."""
        turnos = tuple(
            tuple(time.fromisoformat(h.strip()) for h in faixa.split("-", 1))
            for faixa in horario.split(",")
            if "-" in faixa
        )
        return cls(contato=contato.strip(), turnos=turnos or cls.turnos)  # type: ignore[arg-type]

    def atendendo(self, agora: datetime) -> bool:
        if agora.weekday() >= 5:
            return False
        t = agora.timetz().replace(tzinfo=None)
        return any(ini <= t < fim for ini, fim in self.turnos)

    def proximo_turno(self, agora: datetime) -> datetime:
        dia = agora
        for _ in range(8):
            if dia.weekday() < 5:
                for ini, _fim in self.turnos:
                    inicio = datetime.combine(dia.date(), ini, agora.tzinfo)
                    if inicio > agora:
                        return inicio
            dia = datetime.combine(dia.date() + timedelta(days=1), time(0), agora.tzinfo)
        return agora  # pragma: no cover

    def horario_texto(self) -> str:
        faixas = " e ".join(f"{hora_local_fmt(i)} às {hora_local_fmt(f)}" for i, f in self.turnos)
        return f"seg a sex, {faixas}"
