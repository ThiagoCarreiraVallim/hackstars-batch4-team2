// Lê a pasta local com o export do Prime de UMA empresa, na estrutura que o RPA grava:
//   json/veiculo.json, json/condutor.json, json/abastecimentos_AAAA-MM-DD_AAAA-MM-DD.json
//   precos_rede/AAAA-MM-DD[/HHMM]/precos_rede.json
// O .xlsx e o veiculos.csv trazem as mesmas colunas e ficam de fora (ver docs/DADOS-REAIS.md).
// `json/` é lido sem entrar em subpastas (uma cópia antiga numa subpasta duplicaria as
// transações); subpasta e cadastro repetido viram aviso. Só lê: nada é gravado nem impresso.
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export interface ArquivoPrime {
  /** Caminho relativo à pasta (vai para as mensagens e para o audit_log). */
  nome: string;
  sha256: string;
  json: unknown;
  /** mtime do arquivo: entre duas cópias do mesmo dado, vence a mais nova. */
  modificadoEm?: Date;
}

export interface ArquivosPrime {
  veiculos: ArquivoPrime | null;
  condutores: ArquivoPrime | null;
  /** Em ordem de nome (= ordem de mês). */
  abastecimentos: ArquivoPrime[];
  /** Em ordem de coleta. */
  precosRede: ArquivoPrime[];
  /** Arquivo que existe mas não é JSON válido (nome + motivo, sem conteúdo). */
  ilegiveis: { nome: string; motivo: string }[];
  /** Subpasta ou arquivo deixado de fora (nome + motivo). */
  ignorados?: { nome: string; motivo: string }[];
}

const ABASTECIMENTOS = /^abastecimentos_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.json$/i;

async function existe(caminho: string) {
  try {
    await readdir(caminho);
    return true;
  } catch {
    return false;
  }
}

async function listarRecursivo(dir: string): Promise<string[]> {
  if (!(await existe(dir))) return [];
  const itens = await readdir(dir, { withFileTypes: true });
  const saida: string[] = [];
  for (const item of itens) {
    const caminho = path.join(dir, item.name);
    if (item.isDirectory()) saida.push(...(await listarRecursivo(caminho)));
    else saida.push(caminho);
  }
  return saida;
}

export async function lerPastaPrime(dir: string): Promise<ArquivosPrime> {
  if (!(await existe(dir))) throw new Error(`Pasta não encontrada: ${dir}`);
  const r: ArquivosPrime = {
    veiculos: null,
    condutores: null,
    abastecimentos: [],
    precosRede: [],
    ilegiveis: [],
    ignorados: [],
  };
  const relativo = (caminho: string) => path.relative(dir, caminho).split(path.sep).join('/');
  const ler = async (caminho: string): Promise<ArquivoPrime | null> => {
    const nome = relativo(caminho);
    try {
      const bruto = await readFile(caminho);
      const { mtime } = await stat(caminho);
      const texto = bruto.toString('utf8').replace(/^\uFEFF/, '');
      return {
        nome,
        sha256: createHash('sha256').update(bruto).digest('hex'),
        json: JSON.parse(texto),
        modificadoEm: mtime,
      };
    } catch (e) {
      // a mensagem do JSON.parse pode citar um trecho do arquivo: não repassamos
      r.ilegiveis.push({ nome, motivo: e instanceof SyntaxError ? 'JSON inválido' : 'não abriu' });
      return null;
    }
  };

  const pastaJson = path.join(dir, 'json');
  const itens = (await existe(pastaJson))
    ? (await readdir(pastaJson, { withFileTypes: true })).sort((a, b) =>
        a.name.localeCompare(b.name),
      )
    : [];
  const veiculos: ArquivoPrime[] = [];
  const condutores: ArquivoPrime[] = [];
  for (const item of itens) {
    const caminho = path.join(pastaJson, item.name);
    if (item.isDirectory()) {
      r.ignorados!.push({ nome: relativo(caminho), motivo: 'subpasta de json/ não é lida' });
      continue;
    }
    const base = item.name.toLowerCase();
    if (base === 'veiculo.json' || base === 'veiculos.json') {
      const v = await ler(caminho);
      if (v) veiculos.push(v);
    } else if (base === 'condutor.json' || base === 'condutores.json') {
      const c = await ler(caminho);
      if (c) condutores.push(c);
    } else if (ABASTECIMENTOS.test(base)) {
      const a = await ler(caminho);
      if (a) r.abastecimentos.push(a);
    }
  }
  // dois cadastros (veiculo.json e veiculos.json): vale o mais recente, o outro vira aviso
  const maisRecente = (lista: ArquivoPrime[]) => {
    const [escolhido, ...outros] = [...lista].sort(
      (a, b) => (b.modificadoEm?.getTime() ?? 0) - (a.modificadoEm?.getTime() ?? 0),
    );
    for (const o of outros) {
      r.ignorados!.push({ nome: o.nome, motivo: `cadastro mais antigo que ${escolhido!.nome}` });
    }
    return escolhido ?? null;
  };
  r.veiculos = maisRecente(veiculos);
  r.condutores = maisRecente(condutores);
  const precos = (await listarRecursivo(path.join(dir, 'precos_rede')))
    .filter((c) => path.basename(c).toLowerCase() === 'precos_rede.json')
    .sort();
  for (const caminho of precos) {
    const p = await ler(caminho);
    if (p) r.precosRede.push(p);
  }
  return r;
}

/** Hash do conjunto (vai em importacoes.sha256): muda se qualquer arquivo mudar. */
export function hashDoConjunto(arquivos: ArquivosPrime): string {
  const todos = [
    arquivos.veiculos,
    arquivos.condutores,
    ...arquivos.abastecimentos,
    ...arquivos.precosRede,
  ].filter((a): a is ArquivoPrime => a !== null);
  const h = createHash('sha256');
  for (const a of todos.sort((x, y) => x.nome.localeCompare(y.nome))) {
    h.update(`${a.nome}\u0000${a.sha256}\n`);
  }
  return h.digest('hex');
}
