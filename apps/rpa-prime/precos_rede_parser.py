"""Parser puro do Relatório de Preços da Rede (só biblioteca padrão, sem navegador).

- extrair_tabela_html: acha a tabela com coluna CNPJ e devolve cabeçalho + linhas de postos.
- consolidar: junta várias páginas num só cabeçalho e remove CNPJ repetido.

Mensagens e logs nunca trazem valores de células, só nomes de colunas e contagens.
"""

import datetime
import re
import unicodedata
from html.parser import HTMLParser

COLUNA_DATA = "DATA ATUALIZACAO POSTO"
FORMATOS_DATA = ("%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M")
MINIMO_POSTOS = 150


def _normalizar(texto):
    """Maiúsculas, sem acento e com espaços simples (para comparar nomes de coluna)."""
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return " ".join(sem_acento.upper().split())


def _digitos(texto):
    return re.sub(r"\D", "", texto or "")


class _ExtratorTabelas(HTMLParser):
    """Coleta o texto das células de cada <table>, inclusive tabelas aninhadas."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tabelas = []
        self._pilha = []  # tabelas abertas: {"linhas": [], "linha": None, "celula": None}
        self._ignorar = 0  # profundidade dentro de <script>/<style>

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._ignorar += 1
        elif tag == "table":
            self._pilha.append({"linhas": [], "linha": None, "celula": None})
        elif not self._pilha:
            return
        elif tag == "tr":
            self._fechar_linha()
            self._pilha[-1]["linha"] = []
        elif tag in ("td", "th"):
            self._fechar_celula()
            if self._pilha[-1]["linha"] is None:
                self._pilha[-1]["linha"] = []
            self._pilha[-1]["celula"] = []
        elif tag == "br" and self._pilha[-1]["celula"] is not None:
            self._pilha[-1]["celula"].append(" ")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self._ignorar = max(0, self._ignorar - 1)
        elif not self._pilha:
            return
        elif tag in ("td", "th"):
            self._fechar_celula()
        elif tag == "tr":
            self._fechar_linha()
        elif tag == "table":
            self._fechar_linha()
            self.tabelas.append(self._pilha.pop()["linhas"])

    def handle_data(self, data):
        if self._ignorar or not self._pilha:
            return
        if self._pilha[-1]["celula"] is not None:
            self._pilha[-1]["celula"].append(data)

    def _fechar_celula(self):
        t = self._pilha[-1]
        if t["celula"] is not None and t["linha"] is not None:
            t["linha"].append(" ".join("".join(t["celula"]).split()))
        t["celula"] = None

    def _fechar_linha(self):
        t = self._pilha[-1]
        self._fechar_celula()
        if t["linha"]:
            t["linhas"].append(t["linha"])
        t["linha"] = None

    def close(self):
        super().close()
        while self._pilha:  # HTML malformado: fecha o que ficou aberto
            self._fechar_linha()
            self.tabelas.append(self._pilha.pop()["linhas"])


def _indice_coluna(cabecalho, nome):
    alvo = _normalizar(nome)
    for i, celula in enumerate(cabecalho):
        if _normalizar(celula) == alvo:
            return i
    return None


def _indice_cnpj(cabecalho):
    for i, celula in enumerate(cabecalho):
        if "CNPJ" in _normalizar(celula):
            return i
    return None


def _cnpj_valido(linha, idx):
    return idx < len(linha) and len(_digitos(linha[idx])) == 14


def extrair_tabela_html(html):
    """Devolve [cabecalho, *linhas] da tabela com coluna CNPJ, ou [] se não houver.

    Linhas de paginação, rodapé e totais (sem CNPJ de 14 dígitos) ficam de fora.
    Com mais de uma tabela candidata, vale a que tem mais postos.
    """
    extrator = _ExtratorTabelas()
    extrator.feed(html or "")
    extrator.close()

    melhor = []
    for linhas in extrator.tabelas:
        for pos, linha in enumerate(linhas):
            idx = _indice_cnpj(linha)
            if idx is None:
                continue
            postos = [r for r in linhas[pos + 1 :] if _cnpj_valido(r, idx)]
            if postos and len(postos) + 1 > len(melhor):
                melhor = [linha, *postos]
            break
    return melhor


def _parse_data(texto):
    for formato in FORMATOS_DATA:
        try:
            return datetime.datetime.strptime((texto or "").strip(), formato)
        except ValueError:
            continue
    return None


def _mais_recente(nova, atual, idx_data):
    """True se a linha nova tem data válida e estritamente mais recente que a atual."""
    if idx_data is None:
        return False
    d_nova = _parse_data(nova[idx_data]) if idx_data < len(nova) else None
    d_atual = _parse_data(atual[idx_data]) if idx_data < len(atual) else None
    return d_nova is not None and d_atual is not None and d_nova > d_atual


def consolidar(paginas):
    """Junta páginas (cada uma [cabecalho, *linhas] ou []) num único cabeçalho, sem CNPJ repetido.

    Fica a linha com a DATA ATUALIZAÇÃO POSTO mais recente; empate ou data inválida
    mantém a primeira vista. Cabeçalhos diferentes levantam ValueError (só nomes de coluna).
    Devolve (linhas, metricas).
    """
    cabecalho = None
    linhas_lidas = 0
    sem_cnpj = 0
    unicos = {}  # cnpj -> linha (a ordem de inserção preserva a ordem de leitura)
    idx_cnpj = idx_data = None

    for pagina in paginas:
        if not pagina:
            continue
        cab, *corpo = pagina
        if cabecalho is None:
            cabecalho = cab
            idx_cnpj = _indice_cnpj(cab)
            idx_data = _indice_coluna(cab, COLUNA_DATA)
        elif [_normalizar(c) for c in cab] != [_normalizar(c) for c in cabecalho]:
            raise ValueError(f"Cabeçalho diferente entre páginas: esperado {cabecalho}, veio {cab}")
        for linha in corpo:
            linhas_lidas += 1
            if idx_cnpj is None or not _cnpj_valido(linha, idx_cnpj):
                sem_cnpj += 1
                continue
            chave = _digitos(linha[idx_cnpj])
            if chave not in unicos or _mais_recente(linha, unicos[chave], idx_data):
                unicos[chave] = linha

    linhas = [cabecalho, *unicos.values()] if cabecalho else []
    metricas = {
        "paginas": len(paginas),
        "linhas_lidas": linhas_lidas,
        "postos_unicos": len(unicos),
        "duplicados": linhas_lidas - sem_cnpj - len(unicos),
        "sem_cnpj": sem_cnpj,
        "cidades": _distintos(cabecalho, unicos.values(), "CIDADE", contar=True),
        "ufs": _distintos(cabecalho, unicos.values(), "UF", "ESTADO"),
    }
    return linhas, metricas


def _distintos(cabecalho, linhas, *nomes, contar=False):
    idx = None
    for nome in nomes:
        idx = _indice_coluna(cabecalho or [], nome)
        if idx is not None:
            break
    if idx is None:
        return 0 if contar else []
    valores = {_normalizar(r[idx]) for r in linhas if idx < len(r) and r[idx].strip()}
    return len(valores) if contar else sorted(valores)


def resumo_log(metricas, modo):
    """Linha de log sem credencial nem dado pessoal (postos são empresas)."""
    ufs = ",".join(metricas["ufs"]) or "-"
    return (
        f"Preços da rede: modo={modo} páginas={metricas['paginas']} linhas={metricas['linhas_lidas']} "
        f"postos={metricas['postos_unicos']} duplicados={metricas['duplicados']} "
        f"cidades={metricas['cidades']} ufs={ufs}"
    )


def aviso_poucos_postos(metricas):
    if metricas["postos_unicos"] < MINIMO_POSTOS:
        return "Aviso: poucos postos: confira a paginação"
    return None
