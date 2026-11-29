"""RPA Prime Benefícios: Relatório de Preços da Rede.

Cliente: argumento (python rpa_prime.py <codigo>) ou PRIME_CLIENTE_PRECOS do .env.
Fluxo: login > RELATÓRIOS > Relatório de Preços da Rede > filtros (período de hoje,
status TODOS, estado PRIME_PRECOS_UFS, cidade TODAS ou PRIME_PRECOS_CIDADES, combustível
Todos) > Gerar Relatório > lê todas as páginas > consolida sem CNPJ repetido > salva em
disco (JSON, CSV, HTML) > envia para o S3.

Cuidado com limite de requisições do site: um relatório por UF/cidade pedida (padrão: um só),
com pausas aleatórias entre as ações, 20-40 s entre relatórios e sem repetir a geração sozinho.
"""
import csv
import json
import os
import random
import sys
import unicodedata

import config
import precos_rede_parser as parser
from config import ARGS_CHROMIUM, carregar_env
from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

URL_LOGIN = "https://sistema.primebeneficios.com.br/Default.aspx"
URL_ADMIN = "https://sistema.primebeneficios.com.br/Admin/Admin.aspx"
PAUSA_ENTRE_RELATORIOS = (20, 40)  # mesma faixa de PAUSA_MESMO_CLIENTE em rodar_todos.py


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


def preencher_filtros(page, frame, hoje, uf="MT", cidade=None):
    """cidade=None = TODAS. Devolve False se a cidade pedida não existe no <select>."""
    modal = "#modalValoresCombustiveis "
    # Período: hoje. Digitado como usuário, o campo tem máscara/datepicker.
    frame.locator("a[href='#collapsePeriodo']").click()
    pausa(page, 0.5, 1)
    for campo in ("#TxtInicioPeriodo", "#TxtFimPeriodo"):
        frame.locator(campo).click()
        frame.locator(campo).press_sequentially(hoje, delay=60)
    frame.locator(modal + ".modal-title").click()  # fecha o datepicker
    pausa(page)

    # Estabelecimento: status TODOS, estado da vez (o padrão do site é MT), cidade TODAS ou a pedida.
    frame.locator("a[href='#collapseAbastecimentoVC']").click()
    pausa(page, 0.8, 1.2)
    frame.locator("#slcStatusEstabelecimento").select_option("-1")
    estado = frame.locator("#slcEstado_ValoresComb")
    if estado.evaluate("e=>e.selectedOptions[0].text") != uf:
        estado.select_option(label=uf)  # dispara postback que recarrega as cidades
        page.wait_for_load_state("networkidle")
        pausa(page)
    if cidade is None:
        frame.locator("#slcCidade_ValoresComb").select_option("0")
    else:
        opcoes = frame.locator("#slcCidade_ValoresComb").evaluate("e=>[...e.options].map(o=>o.text.trim())")
        rotulo = achar_cidade(opcoes, cidade)
        if rotulo is None:
            print(f"Aviso: cidade pedida não existe na lista de {uf}; pulando.")
            return False
        frame.locator("#slcCidade_ValoresComb").select_option(label=rotulo)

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
    return True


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


def _sem_acento(texto):
    return unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().casefold().strip()


def achar_cidade(opcoes, cidade):
    """Texto da opção que corresponde à cidade pedida (sem distinguir caixa e acento), ou None."""
    alvo = _sem_acento(cidade)
    return next((o for o in opcoes if _sem_acento(o) == alvo), None)


JS_MODO = """() => {
    const dt = window.jQuery && window.jQuery.fn && window.jQuery.fn.dataTable;
    if (dt && [...document.querySelectorAll('table')].some(t => dt.isDataTable(t))) return 'datatables';
    const links = [...document.querySelectorAll('a')];
    if (links.some(a => /__doPostBack\\(.*Page\\$/.test(a.getAttribute('href') || ''))) return 'servidor';
    if (links.some(a => /^(pr[óo]xim[ao]|next|»|›|>|>>)$/i.test(a.textContent.trim()))) return 'servidor';
    return 'unica';
}"""

JS_DATATABLES_TUDO = """() => {
    const $ = window.jQuery;
    const alvo = [...document.querySelectorAll('table')].filter(t => $.fn.dataTable.isDataTable(t))
        .find(t => /CNPJ/i.test(t.tHead ? t.tHead.innerText : t.rows[0].innerText))
        || [...document.querySelectorAll('table')].find(t => $.fn.dataTable.isDataTable(t));
    $(alvo).DataTable().page.len(-1).draw();
}"""

# Acha a página atual (célula do paginador sem link) e clica na seguinte. clicar=false só confere.
JS_PROXIMA = """(clicar) => {
    const doPost = [...document.querySelectorAll('a')].filter(a => /Page\\$/.test(a.getAttribute('href') || ''));
    const cand = [];
    if (doPost.length) {
        const linha = doPost[0].closest('tr');
        const atual = linha && [...linha.querySelectorAll('span, td')].find(
            e => /^\\d+$/.test(e.textContent.trim()) && !e.querySelector('a') && !e.closest('a'));
        const n = atual ? parseInt(atual.textContent.trim(), 10) : 0;
        cand.push(...doPost.filter(a => a.textContent.trim() === String(n + 1)));
        cand.push(...doPost.filter(a => /Page\\$Next/.test(a.getAttribute('href'))));
        if (!cand.length && n) cand.push(...doPost.filter(a => a.textContent.trim() === '...' &&
            (atual.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)));
    }
    if (!cand.length) cand.push(...[...document.querySelectorAll('a, button')].filter(
        e => /^(pr[óo]xim[ao]|next|»|›|>|>>)$/i.test(e.textContent.trim()) &&
            !e.disabled && !/disabled/.test(e.className + ' ' + (e.parentElement ? e.parentElement.className : ''))));
    if (!cand.length) return false;
    if (clicar) cand[0].click();
    return true;
}"""


def modo_paginacao(popup):
    """'datatables' (paginação no navegador), 'servidor' (links/postback) ou 'unica'."""
    return popup.evaluate(JS_MODO)


def coletar_paginas(popup, max_paginas=None, modo=None):
    """HTML de cada página do relatório. Datatables vira uma só, com todas as linhas."""
    max_paginas = max_paginas or config.precos_max_paginas()
    modo = modo or modo_paginacao(popup)
    if modo == "datatables":
        popup.evaluate(JS_DATATABLES_TUDO)
        popup.wait_for_load_state("networkidle")
        return [popup.content()]
    paginas = [popup.content()]
    if modo != "servidor":
        return paginas
    while True:
        if len(paginas) >= max_paginas:
            if popup.evaluate(JS_PROXIMA, False):
                print(f"Aviso: passou do limite de {max_paginas} páginas; gravando o que foi lido.")
            break
        if not popup.evaluate(JS_PROXIMA, True):
            break
        popup.wait_for_load_state("networkidle")
        pausa(popup)
        html = popup.content()
        if parser.extrair_tabela_html(html) == parser.extrair_tabela_html(paginas[-1]):
            print("Aviso: a página não mudou depois do clique; parando.")
            break
        paginas.append(html)
    return paginas


def coletar_relatorio(popup):
    """Todas as páginas de um relatório já aberto: (modo, [HTML])."""
    modo = modo_paginacao(popup)
    return modo, coletar_paginas(popup, modo=modo)


def salvar(saida, html_referencia, linhas, metricas, hoje, cliente, url, modo, ufs, cidades_pedidas):
    saida.mkdir(parents=True, exist_ok=True)
    arquivos = {
        "html": saida / "precos_rede.html",
        "json": saida / "precos_rede.json",
        "csv": saida / "precos_rede.csv",
    }
    arquivos["html"].write_text(html_referencia, encoding="utf-8")
    arquivos["json"].write_text(
        json.dumps(
            {
                "cliente": cliente,
                "relatorio": "precos_da_rede",
                "data": hoje,
                "url": url,
                "tabelas": [{"id": "precos_rede", "linhas": linhas}],
                "coleta": {**metricas, "modo": modo, "ufs": ufs, "cidades_pedidas": cidades_pedidas},
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    with arquivos["csv"].open("w", newline="", encoding="utf-8-sig") as f:
        csv.writer(f, delimiter=";").writerows(linhas)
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
            ufs = config.precos_ufs()
            cidades = config.precos_cidades()
            pedidos = [(uf, c) for uf in ufs for c in (cidades or [None])]
            paginas, modos, html_ref, url_ref = [], [], None, None
            for i, (uf, cidade) in enumerate(pedidos):
                if i:
                    pausa(page, *PAUSA_ENTRE_RELATORIOS)
                frame = abrir_relatorio_precos_rede(page)
                if not preencher_filtros(page, frame, hoje, uf, cidade):
                    continue
                popup = gerar_relatorio(page, frame)
                modo, htmls = coletar_relatorio(popup)
                modos.append(modo)
                paginas += [parser.extrair_tabela_html(h) for h in htmls]
                if html_ref is None:
                    saida.mkdir(parents=True, exist_ok=True)
                    popup.screenshot(path=str(saida / "precos_rede.png"), full_page=True)
                    html_ref, url_ref = htmls[0], popup.url
                popup.close()
            linhas, metricas = parser.consolidar(paginas)
            if not linhas:
                sys.exit("Nenhuma tabela com CNPJ no relatório.")
            modo = ",".join(sorted(set(modos)))
            print(parser.resumo_log(metricas, modo))
            aviso = parser.aviso_poucos_postos(metricas)
            if aviso:
                print(aviso)
            arquivos = salvar(saida, html_ref, linhas, metricas, hoje, cliente, url_ref, modo, ufs, len(cidades))
            if os.environ.get("S3_UPLOAD", "1") == "1":
                enviar_s3(arquivos, rodada, cliente)
            if not headless or gravar_video:
                page.wait_for_timeout(4000)
        finally:
            ctx.close()  # grava o vídeo, se ativado
            browser.close()


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
