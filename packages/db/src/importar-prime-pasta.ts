// Lê a pasta local com o export do Prime de UMA empresa, na estrutura que o RPA grava:
//   json/veiculo.json, json/condutor.json, json/abastecimentos_AAAA-MM-DD_AAAA-MM-DD.json
//   precos_rede/AAAA-MM-DD[/HHMM]/precos_rede.json
// O .xlsx e o veiculos.csv trazem as mesmas colunas e ficam de fora (ver docs/DADOS-REAIS.md).
// Só lê: nada é gravado nem impresso aqui.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export interface ArquivoPrime {
  /** Caminho relativo à pasta (vai para as mensagens e para o audit_log). */
  nome: string;
  sha256: string;
  json: unknown;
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
  };
  const ler = async (caminho: string): Promise<ArquivoPrime | null> => {
    const nome = path.relative(dir, caminho).split(path.sep).join('/');
    try {
      const bruto = await readFile(caminho);
      const texto = bruto.toString('utf8').replace(/^\uFEFF/, '');
      return {
        nome,
        sha256: createHash('sha256').update(bruto).digest('hex'),
        json: JSON.parse(texto),
      };
    } catch (e) {
      // a mensagem do JSON.parse pode citar um trecho do arquivo: não repassamos
      r.ilegiveis.push({ nome, motivo: e instanceof SyntaxError ? 'JSON inválido' : 'não abriu' });
      return null;
    }
  };

  const pastaJson = path.join(dir, 'json');
  const jsons = (await listarRecursivo(pastaJson)).sort();
  for (const caminho of jsons) {
    const base = path.basename(caminho).toLowerCase();
    if (base === 'veiculo.json' || base === 'veiculos.json') r.veiculos ??= await ler(caminho);
    else if (base === 'condutor.json' || base === 'condutores.json') {
      r.condutores ??= await ler(caminho);
    } else if (ABASTECIMENTOS.test(base)) {
      const a = await ler(caminho);
      if (a) r.abastecimentos.push(a);
    }
  }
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
