"""Máscaras LGPD (iguais a packages/domain/src/regras/lgpd.ts) e formatação para WhatsApp."""

import re
from datetime import date, datetime


def somente_digitos(valor: str) -> str:
    return re.sub(r"\D", "", valor)


def mascarar_cpf(cpf: str) -> str:
    """'52998224725' -> '***.982.247-**'. Já mascarado (vindo da API) passa direto."""
    if "*" in cpf:
        return cpf
    d = somente_digitos(cpf)
    if len(d) != 11:
        return "***.***.***-**"
    return f"***.{d[3:6]}.{d[6:9]}-**"


def mascarar_cnh(cnh: str | None) -> str:
    """'12345678901' -> '*******8901'. Já mascarado (vindo da API) passa direto."""
    if cnh and "*" in cnh:
        return cnh
    d = somente_digitos(cnh or "")
    if len(d) != 11:
        return "*" * 11
    return "*" * 7 + d[-4:]


def data_br(valor: date | datetime | None) -> str:
    if valor is None:
        return "-"
    return valor.strftime("%d/%m/%Y")


def km_br(valor: int | float | None) -> str:
    if valor is None:
        return "-"
    return f"{valor:,.0f}".replace(",", ".") + " km"


def reais(valor: float | None) -> str:
    if valor is None:
        return "-"
    texto = f"{valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {texto}"


_CPF_SOLTO = re.compile(r"(?<!\d)(\d{3})\.?(\d{3})\.?(\d{3})-?(\d{2})(?!\d)")


def para_whatsapp(texto: str) -> str:
    """Converte markdown comum para o estilo do WhatsApp e mascara CPF que escapar."""
    texto = re.sub(r"\*\*(.+?)\*\*", r"*\1*", texto)
    texto = re.sub(r"__(.+?)__", r"_\1_", texto)
    texto = re.sub(r"^\s{0,3}#{1,6}\s*(.+)$", r"*\1*", texto, flags=re.MULTILINE)
    texto = _CPF_SOLTO.sub(lambda m: f"***.{m.group(2)}.{m.group(3)}-**", texto)
    return texto.strip()
