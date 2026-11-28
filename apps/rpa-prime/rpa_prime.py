"""RPA Prime Benefícios: Relatório de Preços da Rede.

Cliente: argumento (python rpa_prime.py <codigo>) ou PRIME_CLIENTE_PRECOS do .env.
Fluxo: login > RELATÓRIOS > Relatório de Preços da Rede > filtros (período de hoje,
status TODOS, estado MT, cidade TODAS, combustível Todos) > Gerar Relatório > lê a
tabela do relatório > salva em disco (JSON, CSV, HTML) > envia para o S3.

Cuidado com limite de requisições do site: o script faz UM pedido de relatório por
execução, com pausas aleatórias entre as ações e sem repetir a geração sozinho.
"""
import csv
import json
import os
import random
import sys

import config
from config import ARGS_CHROMIUM, carregar_env
from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

URL_LOGIN = "https://sistema.primebeneficios.com.br/Default.aspx"
URL_ADMIN = "https://sistema.primebeneficios.com.br/Admin/Admin.aspx"
def pausa(page, minimo=0.8, maximo=1.8):
    """Pausa aleatória entre ações para não parecer rajada de requisições."""
    page.wait_for_timeout(int(random.uniform(minimo, maximo) * 1000))


def login(page, cliente, usuario, senha):
    page.goto(URL_LOGIN, wait_until="domcontentloaded")
    page.fill("#cliente", cliente)
    page.fill("#login", usuario)
    page.fill("#pass", senha)
    pausa(page)
    page.click("#submit-form")
    page.wait_for_load_state("networkidle")


def abrir_relatorio_precos_rede(page):
    """Menu RELATÓRIOS > card 'Preços da Rede' > botão Relatório (o menu carrega num iframe)."""
    page.get_by_text("RELATÓRIOS", exact=True).first.click()
    frame = page.frame_locator("iframe").first
    botao = frame.locator("#btnModal_ValoresComb")
    botao.wait_for(state="visible", timeout=15000)
    botao.scroll_into_view_if_needed()
    pausa(page)
    botao.click()
    frame.locator("#modalValoresCombustiveis").wait_for(state="visible", timeout=15000)
    page.wait_for_timeout(1000)  # fim da animação do modal
    return frame


def preencher_filtros(page, frame, hoje):
    modal = "#modalValoresCombustiveis "
    # Período: hoje. Digitado como usuário, o campo tem máscara/datepicker.
    frame.locator("a[href='#collapsePeriodo']").click()
    pausa(page, 0.5, 1)
    for campo in ("#TxtInicioPeriodo", "#TxtFimPeriodo"):
        frame.locator(campo).click()
        frame.locator(campo).press_sequentially(hoje, delay=60)
    frame.locator(modal + ".modal-title").click()  # fecha o datepicker
    pausa(page)

    # Estabelecimento: status TODOS, estado MT (já vem MT; só confere), cidade TODAS.
    frame.locator("a[href='#collapseAbastecimentoVC']").click()
    pausa(page, 0.8, 1.2)
    frame.locator("#slcStatusEstabelecimento").select_option("-1")
    estado = frame.locator("#slcEstado_ValoresComb")
    if estado.evaluate("e=>e.selectedOptions[0].text") != "MT":
        estado.select_option(label="MT")  # dispara postback que recarrega as cidades
        page.wait_for_load_state("networkidle")
        pausa(page)
    frame.locator("#slcCidade_ValoresComb").select_option("0")

    # Combustível: Todos (padrão). Confere para não depender do padrão do site.
    if frame.locator("#DrpCombustivel").evaluate("e=>e.value") != "5":
        sys.exit("Combustível não está em Todos")

    valores = {
        "inicio": frame.locator("#TxtInicioPeriodo").input_value(),
        "fim": frame.locator("#TxtFimPeriodo").input_value(),
        "estado": estado.evaluate("e=>e.selectedOptions[0].text"),
        "cidade": frame.locator("#slcCidade_ValoresComb").evaluate("e=>e.selectedOptions[0].text"),
    }
    if valores["inicio"] != hoje or valores["fim"] != hoje:
        sys.exit(f"Período não foi preenchido: {valores}")
    print("Filtros:", valores)


def gerar_relatorio(page, frame):
    """Clica em Gerar Relatório uma única vez. O relatório abre em uma nova aba."""
    avisos = []
    page.on("dialog", lambda d: (avisos.append(d.message), d.dismiss()))
    try:
        with page.context.expect_page(timeout=60000) as nova:
            pausa(page)
            frame.locator("#geraRelatorioComb").click()
        popup = nova.value
    except PWTimeout:
        page.screenshot(path=str(config.pasta_saida() / "falha_gerar.png"))
        sys.exit(f"Relatório não abriu. Avisos do site: {avisos}")
    popup.wait_for_load_state("networkidle", timeout=120000)
    return popup


def extrair_tabelas(popup):
    return popup.evaluate(
        """() => [...document.querySelectorAll('table')].map(t => ({
            id: t.id,
            linhas: [...t.rows].map(r => [...r.cells].map(c => c.innerText.trim()))
        })).filter(t => t.linhas.length)"""
    )


def salvar(saida, popup, hoje, cliente):
    saida.mkdir(parents=True, exist_ok=True)
    tabelas = extrair_tabelas(popup)
    maior = max(tabelas, key=lambda t: len(t["linhas"]), default={"linhas": []})["linhas"]
    arquivos = {
        "html": saida / "precos_rede.html",
        "json": saida / "precos_rede.json",
        "csv": saida / "precos_rede.csv",
    }
    arquivos["html"].write_text(popup.content(), encoding="utf-8")
    arquivos["json"].write_text(
        json.dumps(
            {"cliente": cliente, "relatorio": "precos_da_rede", "data": hoje, "url": popup.url, "tabelas": tabelas},
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    with arquivos["csv"].open("w", newline="", encoding="utf-8-sig") as f:
        csv.writer(f, delimiter=";").writerows(maior)
    popup.screenshot(path=str(saida / "precos_rede.png"), full_page=True)
    print(f"Tabelas: {len(tabelas)} | linhas na maior: {len(maior)}")
    return arquivos


def enviar_s3(arquivos, rodada, cliente):
    """rodada = AAAA-MM-DD/HHMM: cada execução vai para uma pasta própria (não sobrescreve)."""
    s3 = config.s3_client()
    bucket = config.bucket()
    prefixo = f"{config.pasta_s3(cliente)}/precos_rede"
    for ext, caminho in arquivos.items():
        chave = f"{prefixo}/{rodada}/precos_rede.{ext}"
        s3.upload_file(str(caminho), bucket, chave)
        print(f"S3: s3://{bucket}/{chave}")


def main(cliente=None):
    carregar_env()
    cliente = cliente or config.cliente_precos()
    usuario, senha = config.credenciais()
    headless = os.environ.get("HEADLESS", "1") != "0"
    gravar_video = os.environ.get("VIDEO") == "1"
    agora = config.agora()
    hoje = agora.strftime("%d/%m/%Y")
    rodada = agora.strftime("%Y-%m-%d/%H%M")
    saida = config.pasta_saida() / cliente / rodada
    shots = config.pasta_saida() / "screenshots"
    shots.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless, slow_mo=0 if headless else 500, args=ARGS_CHROMIUM)
        video = {"record_video_dir": str(shots / "video")} if gravar_video else {}
        ctx = browser.new_context(viewport={"width": 1366, "height": 900}, **video)
        page = ctx.new_page()
        try:
            login(page, cliente, usuario, senha)
            page.goto(URL_ADMIN, wait_until="networkidle")
            if "Default.aspx" in page.url or "Sessão expirou" in page.content():
                sys.exit("Login falhou ou sessão não foi criada.")
            print("Login ok:", page.url)

            pausa(page)
            frame = abrir_relatorio_precos_rede(page)
            preencher_filtros(page, frame, hoje)
            popup = gerar_relatorio(page, frame)
            arquivos = salvar(saida, popup, hoje, cliente)
            if os.environ.get("S3_UPLOAD", "1") == "1":
                enviar_s3(arquivos, rodada, cliente)
            if not headless or gravar_video:
                page.wait_for_timeout(4000)
        finally:
            ctx.close()  # grava o vídeo, se ativado
            browser.close()


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
