"""Gera HTML sintético do relatório (CNPJs e nomes inventados)."""

CABECALHO = ["CNPJ", "POSTO", "CIDADE", "UF", "DATA ATUALIZAÇÃO POSTO", "GASOLINA"]


def cnpj(n):
    return f"{n:014d}"


def linha(n, cidade="Cidade A", data="01/05/2026 10:00:00", preco="5,99"):
    return [cnpj(n), f"Posto Teste {n}", cidade, "MT", data, preco]


def tabela_html(linhas, cabecalho=CABECALHO, extra=""):
    th = "".join(f"<th>{c}</th>" for c in cabecalho)
    corpo = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in l) + "</tr>" for l in linhas)
    return f"<html><body><table><tr>{th}</tr>{corpo}{extra}</table></body></html>"
