"""Coleta incremental da API Prime: abastecimentos, veículos e condutores, por empresa.

Cada empresa (código de cliente do Prime) tem a própria chave (`@key`, na tela Integrações do
sistema Prime). Configuração no `.env` do servidor, com os códigos, nomes e chaves reais
(o exemplo abaixo é recusado de propósito):

    PRIME_EMPRESAS=1001=Empresa A,1002=Empresa B
    PRIME_CHAVE_1001=...

Os dados ficam num SQLite (`PRIME_DADOS_DIR/prime.sqlite`) e em CSVs por empresa. A cada
execução só se pede à API o período desde a última coleta (menos `PRIME_SOBREPOSICAO_DIAS`,
para pegar status que mudaram); o que já existe é atualizado pelo código, sem duplicar.
Veículos e condutores vêm inteiros (a API não filtra por data) e também entram por código.

LGPD: os condutores têm nome, CPF e CNH. Os logs só trazem empresa e contagens; a chave e a
URL (que contém a chave) nunca vão para o log.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import re
import sqlite3
import time
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

log = logging.getLogger("coleta_prime")

API_URL_PADRAO = "https://ws.sisatec.com.br/api"
# exemplo usado na documentação: nunca é coletado (produção precisa das empresas reais)
EMPRESAS_DE_EXEMPLO = {("1001", "Empresa A"), ("1002", "Empresa B")}
# mensagem da API para período sem registros (não é erro)
SEM_REGISTROS = re.compile(r"nenhum|n[aã]o (foi |foram )?encontrad", re.IGNORECASE)

ESQUEMA = """
CREATE TABLE IF NOT EXISTS abastecimentos (
    empresa TEXT NOT NULL,
    codigo TEXT NOT NULL,
    data TEXT,
    hora TEXT,
    placa TEXT,
    status TEXT,
    valor REAL,
    litros REAL,
    dados TEXT NOT NULL,
    coletado_em TEXT NOT NULL,
    PRIMARY KEY (empresa, codigo)
);
CREATE INDEX IF NOT EXISTS ix_abastecimentos_data ON abastecimentos (empresa, data);
CREATE TABLE IF NOT EXISTS veiculos (
    empresa TEXT NOT NULL,
    codigo TEXT NOT NULL,
    placa TEXT,
    dados TEXT NOT NULL,
    coletado_em TEXT NOT NULL,
    PRIMARY KEY (empresa, codigo)
);
CREATE TABLE IF NOT EXISTS condutores (
    empresa TEXT NOT NULL,
    codigo TEXT NOT NULL,
    dados TEXT NOT NULL,
    coletado_em TEXT NOT NULL,
    PRIMARY KEY (empresa, codigo)
);
CREATE TABLE IF NOT EXISTS coletas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    empresa TEXT NOT NULL,
    executado_em TEXT NOT NULL,
    inicio TEXT NOT NULL,
    coletado_ate TEXT,
    abastecimentos_novos INTEGER NOT NULL DEFAULT 0,
    abastecimentos_alterados INTEGER NOT NULL DEFAULT 0,
    veiculos INTEGER,
    condutores INTEGER,
    erro TEXT
);
"""

TABELAS = {
    # tabela: campos da API que identificam a linha, em ordem de preferência
    "abastecimentos": ("codAbastecimento",),
    "veiculos": ("cod_veiculo",),
    "condutores": ("reg_condutor", "matricula_condutor"),
}


class ErroPrime(Exception):
    """Erro da API Prime. A mensagem nunca contém a chave."""


@dataclass(frozen=True)
class Empresa:
    codigo: str
    nome: str
    chave: str = ""

    @property
    def pasta(self) -> str:
        nome = re.sub(r"[^\w .-]", "", self.nome).strip() or self.codigo
        return f"{self.codigo} - {nome}"


@dataclass(frozen=True)
class Config:
    empresas: tuple[Empresa, ...]
    sem_chave: tuple[str, ...]
    dados_dir: Path
    data_inicio: date
    sobreposicao_dias: int
    intervalo_h: float
    pausa_s: float
    api_url: str


def ler_config(env: Mapping[str, str]) -> Config:
    empresas: list[Empresa] = []
    sem_chave: list[str] = []
    for item in env.get("PRIME_EMPRESAS", "").split(","):
        codigo, _, nome = (parte.strip() for parte in item.partition("="))
        if not codigo:
            continue
        if not codigo.isdigit():
            raise ValueError(f"PRIME_EMPRESAS: código de cliente inválido: {codigo!r}")
        if (codigo, nome) in EMPRESAS_DE_EXEMPLO:
            raise ValueError(
                "PRIME_EMPRESAS está com o exemplo da documentação; "
                "use os códigos e nomes reais no .env"
            )
        chave = env.get(f"PRIME_CHAVE_{codigo}", "").strip()
        if chave:
            empresas.append(Empresa(codigo, nome or codigo, chave))
        else:
            sem_chave.append(codigo)
    return Config(
        empresas=tuple(empresas),
        sem_chave=tuple(sem_chave),
        dados_dir=Path(env.get("PRIME_DADOS_DIR") or "dados"),
        data_inicio=date.fromisoformat(env.get("PRIME_DATA_INICIO") or "2025-01-01"),
        sobreposicao_dias=int(env.get("PRIME_SOBREPOSICAO_DIAS") or 7),
        intervalo_h=float(env.get("PRIME_COLETA_INTERVALO_H") or 6),
        pausa_s=float(env.get("PRIME_PAUSA_S") or 3),
        api_url=(env.get("PRIME_API_URL") or API_URL_PADRAO).rstrip("/"),
    )


# ---------------------------------------------------------------- API


def ler_pagina(corpo: Any) -> tuple[list[dict], int]:
    """Resposta de abastecimentos -> (linhas, total de páginas). A API devolve um objeto (ou
    lista de objetos) com `abastecimentos` e `total_paginas`; aceita também a lista direta."""
    partes = corpo if isinstance(corpo, list) else [corpo]
    linhas: list[dict] = []
    total, achou = 1, False
    for parte in partes:
        if not isinstance(parte, dict):
            continue
        baixo = {k.lower(): v for k, v in parte.items()}
        if "abastecimentos" in baixo:
            achou = True
            linhas += baixo["abastecimentos"] or []
            total = max(total, int(baixo.get("total_paginas") or 1))
    if achou:
        return linhas, total
    if isinstance(corpo, list) and all(
        isinstance(item, dict) and "codabastecimento" in {k.lower() for k in item} for item in corpo
    ):
        return corpo, 1
    raise ErroPrime("formato de resposta de abastecimentos não reconhecido")


class ClientePrime:
    def __init__(
        self,
        empresa: Empresa,
        http: httpx.Client,
        api_url: str = API_URL_PADRAO,
        pausa_s: float = 3,
        dormir: Callable[[float], None] = time.sleep,
        max_esperas: int = 20,
    ) -> None:
        self.empresa = empresa
        self._http = http
        self._api_url = api_url
        self._pausa_s = pausa_s
        self._dormir = dormir
        self._max_esperas = max_esperas

    def _get(self, caminho: str, params: dict | None = None) -> Any:
        """GET com pausa entre pedidos (a API limita a frequência), espera crescente quando o
        limite é atingido e 3 tentativas para falhas de rede ou HTTP."""
        tentativas = esperas = 0
        while True:
            self._dormir(self._pausa_s)
            try:
                resposta = self._http.get(self._api_url + caminho, params=params, timeout=300)
            except httpx.HTTPError as exc:
                erro = type(exc).__name__  # a mensagem do httpx traz a URL, que tem a chave
            else:
                try:
                    corpo = resposta.json()
                except ValueError:
                    corpo = None
                mensagem = str(corpo.get("Message", "")) if isinstance(corpo, dict) else ""
                if resposta.status_code == 429 or "limite de requisi" in mensagem.lower():
                    if esperas >= self._max_esperas:
                        raise ErroPrime("limite de requisições da API persistiu")
                    segundos = min(30 * 2**esperas, 300)
                    esperas += 1
                    log.info(
                        "empresa %s: limite da API, aguardando %ss", self.empresa.codigo, segundos
                    )
                    self._dormir(segundos)
                    continue
                if mensagem and SEM_REGISTROS.search(mensagem):
                    return []
                if mensagem:
                    raise ErroPrime(mensagem.replace(self.empresa.chave, "***"))
                if resposta.status_code == 200 and corpo is not None:
                    return corpo
                erro = f"HTTP {resposta.status_code}"
            tentativas += 1
            if tentativas >= 3:
                raise ErroPrime(f"falha após 3 tentativas ({erro})")
            self._dormir(5 * tentativas)

    def abastecimentos(self, inicio: date, fim: date) -> list[dict]:
        linhas: list[dict] = []
        pagina = total = 1
        while pagina <= total:
            corpo = self._get(
                "/abastecimento/novo/bydata",
                {
                    "codigo": self.empresa.codigo,
                    "key": self.empresa.chave,
                    "data1": inicio.strftime("%m-%d-%Y"),
                    "data2": fim.strftime("%m-%d-%Y"),
                    "status": 2,  # ativos e inativos (bloqueados)
                    "tipo_posto": 2,  # internos e externos
                    "tipo_servico": 0,  # todos os serviços
                    "pagina": pagina,
                },
            )
            novas, total = ler_pagina(corpo)
            linhas += novas
            pagina += 1
        return linhas

    def veiculos(self) -> list[dict]:
        return self._lista("veiculo")

    def condutores(self) -> list[dict]:
        return self._lista("condutor")

    def _lista(self, rota: str) -> list[dict]:
        corpo = self._get(f"/{rota}/{self.empresa.codigo}/{self.empresa.chave}")
        if not isinstance(corpo, list):
            raise ErroPrime(f"formato de resposta de {rota} não reconhecido")
        return [item for item in corpo if isinstance(item, dict)]


# ---------------------------------------------------------------- conversões


def para_numero(valor: Any) -> float | None:
    """'1.234,56', '40,5', '40.5', 12 -> float. None se vazio ou não numérico."""
    if isinstance(valor, int | float) and not isinstance(valor, bool):
        return float(valor)
    texto = str(valor or "").replace("R$", "").strip()
    if "," in texto and texto.rfind(",") > texto.rfind("."):
        texto = texto.replace(".", "").replace(",", ".")
    else:
        texto = texto.replace(",", "")
    return float(texto) if re.fullmatch(r"-?\d+(\.\d+)?", texto) else None


def para_data_iso(valor: Any) -> str | None:
    """'dd/MM/yyyy' (com ou sem hora) -> 'yyyy-mm-dd'."""
    try:
        return datetime.strptime(str(valor).strip()[:10], "%d/%m/%Y").date().isoformat()
    except ValueError:
        return None


def codigo_da_linha(linha: dict, campos: tuple[str, ...]) -> str:
    for campo in campos:
        valor = linha.get(campo)
        if valor not in (None, ""):
            return str(valor).strip()
    # sem código: identifica pelo conteúdo (linha idêntica não duplica)
    return "sem-codigo:" + hashlib.sha1(_json(linha).encode()).hexdigest()


def _json(linha: dict) -> str:
    return json.dumps(linha, ensure_ascii=False, sort_keys=True)


# ---------------------------------------------------------------- armazenamento


def abrir_banco(caminho: Path) -> sqlite3.Connection:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    conexao = sqlite3.connect(caminho)
    conexao.executescript(ESQUEMA)
    return conexao


def gravar(
    conexao: sqlite3.Connection, tabela: str, empresa: str, linhas: list[dict], agora: str
) -> tuple[int, int]:
    """Insere ou atualiza pelo código. Devolve (novos, alterados); igual não conta."""
    campos = TABELAS[tabela]
    novos = alterados = 0
    for linha in linhas:
        codigo = codigo_da_linha(linha, campos)
        dados = _json(linha)
        atual = conexao.execute(
            f"SELECT dados FROM {tabela} WHERE empresa = ? AND codigo = ?", (empresa, codigo)
        ).fetchone()
        if atual and atual[0] == dados:
            continue
        extras: dict[str, Any] = {}
        if tabela == "abastecimentos":
            extras = {
                "data": para_data_iso(linha.get("data")),
                "hora": linha.get("hora"),
                "placa": linha.get("placa"),
                "status": linha.get("status"),
                "valor": para_numero(linha.get("valor")),
                "litros": para_numero(linha.get("quantidadeLitros")),
            }
        elif tabela == "veiculos":
            extras = {"placa": linha.get("placa_veiculo")}
        colunas = ["empresa", "codigo", *extras, "dados", "coletado_em"]
        valores = [empresa, codigo, *extras.values(), dados, agora]
        conexao.execute(
            f"INSERT OR REPLACE INTO {tabela} ({', '.join(colunas)}) "
            f"VALUES ({', '.join('?' * len(colunas))})",
            valores,
        )
        if atual:
            alterados += 1
        else:
            novos += 1
    conexao.commit()
    return novos, alterados


def ultima_data_coletada(conexao: sqlite3.Connection, empresa: str) -> date | None:
    valor = conexao.execute(
        "SELECT MAX(coletado_ate) FROM coletas WHERE empresa = ?", (empresa,)
    ).fetchone()[0]
    return date.fromisoformat(valor) if valor else None


def blocos_mensais(inicio: date, fim: date) -> Iterator[tuple[date, date]]:
    """Um bloco por mês. Cada bloco vai até o dia 1 seguinte (se a API tratar o fim como
    exclusivo, nada se perde; se não, a repetição é absorvida pelo código)."""
    atual = inicio
    while atual <= fim:
        proximo = (atual.replace(day=1) + timedelta(days=32)).replace(day=1)
        yield atual, min(proximo, fim)
        atual = proximo


# ---------------------------------------------------------------- coleta


@dataclass
class Resultado:
    empresa: str
    inicio: date
    coletado_ate: date | None = None
    abastecimentos_novos: int = 0
    abastecimentos_alterados: int = 0
    veiculos: int | None = None
    condutores: int | None = None
    erros: list[str] | None = None


def coletar_empresa(
    conexao: sqlite3.Connection,
    cliente: ClientePrime,
    config: Config,
    hoje: date,
    desde: date | None = None,
) -> Resultado:
    empresa = cliente.empresa.codigo
    ultima = ultima_data_coletada(conexao, empresa)
    if desde:
        inicio = desde
    elif ultima:
        inicio = max(ultima - timedelta(days=config.sobreposicao_dias), config.data_inicio)
    else:
        inicio = config.data_inicio
    fim = hoje + timedelta(days=1)  # margem para o fuso e para fim exclusivo
    resultado = Resultado(empresa, inicio, erros=[])
    agora = datetime.now(UTC).isoformat(timespec="seconds")

    try:
        for de, ate in blocos_mensais(inicio, fim):
            novos, alterados = gravar(
                conexao, "abastecimentos", empresa, cliente.abastecimentos(de, ate), agora
            )
            resultado.abastecimentos_novos += novos
            resultado.abastecimentos_alterados += alterados
            # o que já foi gravado conta como coletado, mesmo que um mês seguinte falhe
            resultado.coletado_ate = min(ate, hoje)
            log.info(
                "empresa %s: %s a %s, %s novos, %s alterados", empresa, de, ate, novos, alterados
            )
    except ErroPrime as exc:
        resultado.erros.append(f"abastecimentos: {exc}")

    for tabela, buscar in (("veiculos", cliente.veiculos), ("condutores", cliente.condutores)):
        try:
            linhas = buscar()
        except ErroPrime as exc:
            resultado.erros.append(f"{tabela}: {exc}")
            continue
        gravar(conexao, tabela, empresa, linhas, agora)
        setattr(resultado, tabela, len(linhas))

    conexao.execute(
        "INSERT INTO coletas (empresa, executado_em, inicio, coletado_ate, abastecimentos_novos,"
        " abastecimentos_alterados, veiculos, condutores, erro) VALUES (?,?,?,?,?,?,?,?,?)",
        (
            empresa,
            agora,
            inicio.isoformat(),
            resultado.coletado_ate.isoformat() if resultado.coletado_ate else None,
            resultado.abastecimentos_novos,
            resultado.abastecimentos_alterados,
            resultado.veiculos,
            resultado.condutores,
            "; ".join(resultado.erros) or None,
        ),
    )
    conexao.commit()
    return resultado


def exportar_csv(conexao: sqlite3.Connection, empresa: Empresa, dados_dir: Path) -> None:
    """Um CSV por tabela na pasta da empresa (separador ';', abre direto no Excel)."""
    pasta = dados_dir / empresa.pasta
    pasta.mkdir(parents=True, exist_ok=True)
    for tabela in TABELAS:
        ordem = "data, hora, codigo" if tabela == "abastecimentos" else "codigo"
        linhas = [
            json.loads(dados)
            for (dados,) in conexao.execute(
                f"SELECT dados FROM {tabela} WHERE empresa = ? ORDER BY {ordem}",
                (empresa.codigo,),
            )
        ]
        colunas = list(dict.fromkeys(chave for linha in linhas for chave in linha))
        temporario = pasta / f".{tabela}.csv.tmp"
        with temporario.open("w", newline="", encoding="utf-8-sig") as arquivo:
            escritor = csv.DictWriter(arquivo, colunas, delimiter=";", extrasaction="ignore")
            escritor.writeheader()
            for linha in linhas:
                escritor.writerow(
                    {
                        k: json.dumps(v, ensure_ascii=False) if isinstance(v, dict | list) else v
                        for k, v in linha.items()
                    }
                )
        temporario.replace(pasta / f"{tabela}.csv")


def executar(
    config: Config,
    codigos: list[str] | None = None,
    desde: date | None = None,
    csv_por_empresa: bool = True,
    http: httpx.Client | None = None,
    dormir: Callable[[float], None] = time.sleep,
    hoje: date | None = None,
) -> list[Resultado]:
    empresas = [e for e in config.empresas if not codigos or e.codigo in codigos]
    if config.sem_chave:
        log.warning("sem chave no .env (PRIME_CHAVE_<codigo>): %s", ", ".join(config.sem_chave))
    if not empresas:
        log.warning("nenhuma empresa para coletar: preencha PRIME_EMPRESAS e PRIME_CHAVE_<codigo>")
        return []
    hoje = hoje or datetime.now(UTC).date()
    resultados = []
    proprio = http is None
    http = http or httpx.Client()
    try:
        with abrir_banco(config.dados_dir / "prime.sqlite") as conexao:
            for empresa in empresas:
                cliente = ClientePrime(empresa, http, config.api_url, config.pausa_s, dormir)
                resultado = coletar_empresa(conexao, cliente, config, hoje, desde)
                resultados.append(resultado)
                if csv_por_empresa:
                    exportar_csv(conexao, empresa, config.dados_dir)
                log.info(
                    "empresa %s (%s): %s novos, %s alterados, %s veiculos, %s condutores%s",
                    empresa.codigo,
                    empresa.nome,
                    resultado.abastecimentos_novos,
                    resultado.abastecimentos_alterados,
                    resultado.veiculos,
                    resultado.condutores,
                    f", ERROS: {'; '.join(resultado.erros)}" if resultado.erros else "",
                )
    finally:
        if proprio:
            http.close()
    return resultados


def ambiente(arquivo_env: Path = Path(".env")) -> dict[str, str]:
    """Variáveis do processo, completadas pelo .env local (fora do Docker)."""
    valores: dict[str, str] = {}
    if arquivo_env.exists():
        from dotenv import dotenv_values  # vem com o pydantic-settings

        valores = {k: v for k, v in dotenv_values(arquivo_env).items() if v is not None}
    return {**valores, **os.environ}


def main(argv: list[str] | None = None, dormir: Callable[[float], None] = time.sleep) -> int:
    parser = argparse.ArgumentParser(description="Coleta incremental da API Prime por empresa.")
    parser.add_argument("--empresas", nargs="+", help="só estes códigos (padrão: todos do .env)")
    parser.add_argument(
        "--desde",
        type=date.fromisoformat,
        help="AAAA-MM-DD: recoleta a partir desta data (ignora a última coleta)",
    )
    parser.add_argument(
        "--loop", action="store_true", help="repete a cada PRIME_COLETA_INTERVALO_H"
    )
    parser.add_argument("--sem-csv", action="store_true", help="não regrava os CSVs")
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=os.environ.get("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    # o httpx loga a URL de cada pedido, e a URL tem a chave
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)

    try:
        config = ler_config(ambiente())
    except ValueError as exc:
        log.error("configuração inválida: %s", exc)
        return 2
    while True:
        resultados = executar(config, args.empresas, args.desde, not args.sem_csv, dormir=dormir)
        falhou = any(r.erros for r in resultados)
        if not args.loop:
            return 1 if falhou or not resultados else 0
        args.desde = None  # o --desde vale só para a primeira rodada
        log.info("próxima coleta em %sh", config.intervalo_h)
        dormir(config.intervalo_h * 3600)
