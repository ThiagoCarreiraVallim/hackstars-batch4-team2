"""RPA Prime Benefícios: Consulta > Veículos > Ações > CSV.

Cliente: argumento (python rpa_veiculos.py <codigo>).

Baixa o CSV de veículos, salva em saida/AAAA-MM-DD/ e envia para o S3.
Faz UM download por execução, com pausas aleatórias entre as ações.
"""
import csv
import os
import sys

from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

import config
from config import ARGS_CHROMIUM, carregar_env
from rpa_prime import URL_ADMIN, login, pausa


def abrir_consulta_veiculos(page):
    """Menu CONSULTA > submenu Veículos (os dois carregam em iframes)."""
    page.get_by_text("CONSULTA", exact=True).first.click()
    link = None
    for _ in range(20):
        for f in page.frames:
            if "SubMenuConsulta" in f.url and f.locator("#consulta_veiculo").count():
                link = f.locator("#consulta_veiculo")
                break
        if link:
            break
        page.wait_for_timeout(500)
    if link is None:
        sys.exit("Submenu Veículos não encontrado")
    pausa(page)
    link.click()
    for _ in range(40):
        for f in page.frames:
            if "Consulta_Veiculo" in f.url and f.get_by_role("button", name="Ações").count():
                return f
        page.wait_for_timeout(500)
    sys.exit("Tela de consulta de veículos não carregou")


def baixar_csv(page, frame, destino):
    frame.get_by_role("button", name="Ações").click()
    pausa(page, 0.5, 1)
    try:
        with page.expect_download(timeout=120000) as dl:
            frame.locator("#download_csv2").click()
    except PWTimeout:
        page.screenshot(path=str(config.pasta_saida() / "falha_veiculos.png"))
        sys.exit("O download do CSV não começou")
    dl.value.save_as(destino)
    print("CSV salvo:", destino, "| nome original:", dl.value.suggested_filename)


def converter_utf8(original):
    """O site entrega o CSV em UTF-16 LE; gera uma cópia UTF-8 (com BOM, abre certo no Excel)."""
    texto = original.read_text(encoding="utf-16")
    copia = original.with_name("veiculos_utf8.csv")
    copia.write_text(texto, encoding="utf-8-sig", newline="")
    linhas = list(csv.reader(texto.splitlines(), delimiter=","))
    print(f"Veículos (linhas sem cabeçalho): {len(linhas) - 1} | colunas: {len(linhas[0])}")
    return copia


def enviar_s3(caminho, rodada, cliente):
    """rodada = AAAA-MM-DD/HHMM: cada execução vai para uma pasta própria (não sobrescreve)."""
    chave = f"{config.pasta_s3(cliente)}/veiculos/{rodada}/{caminho.name}"
    config.s3_client().upload_file(str(caminho), config.bucket(), chave)
    print(f"S3: s3://{config.bucket()}/{chave}")


def main(cliente=None):
    carregar_env()
    cliente = cliente or sys.exit("Informe o código do cliente")
    usuario, senha = config.credenciais()
    headless = os.environ.get("HEADLESS", "1") != "0"
    rodada = config.agora().strftime("%Y-%m-%d/%H%M")
    saida = config.pasta_saida() / cliente / rodada
    saida.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless, slow_mo=0 if headless else 500, args=ARGS_CHROMIUM)
        ctx = browser.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
        page = ctx.new_page()
        try:
            login(page, cliente, usuario, senha)
            page.goto(URL_ADMIN, wait_until="networkidle")
            if "Default.aspx" in page.url or "Sessão expirou" in page.content():
                sys.exit("Login falhou ou sessão não foi criada.")
            print("Login ok")
            pausa(page)
            frame = abrir_consulta_veiculos(page)
            pausa(page)
            destino = saida / "veiculos.csv"
            baixar_csv(page, frame, destino)
        finally:
            ctx.close()
            browser.close()

    copia = converter_utf8(destino)
    if os.environ.get("S3_UPLOAD", "1") == "1":
        for arq in (destino, copia):
            enviar_s3(arq, rodada, cliente)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
