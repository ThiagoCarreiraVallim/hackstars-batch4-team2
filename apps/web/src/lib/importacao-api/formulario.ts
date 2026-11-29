// Leitura (zod) dos formulários da tela /importacao antes de falar com a API (R7): o arquivo
// enviado e os campos de cada fonte, e a cidade/UF de uma filial no mapa de unidades.
import { can } from '@frota/auth';
import { z } from 'zod';
import type { Sessao } from '../sessao';
import { FONTES_PLANILHA, VALORES_PLANILHA, type FontePlanilha, type ValoresPlanilha } from './api';

export const SEM_PERMISSAO_IMPORTAR = 'Seu perfil não importa arquivos.';
export const SEM_PERMISSAO_MAPA = 'Seu perfil não edita o mapa de unidades.';

/** Importar planilha: gestor de frota (veiculos:editar ou integracoes:gerir, #127). */
export function podeImportar(sessao: Pick<Sessao, 'roles' | 'scopes'> | null): boolean {
  return can(sessao, 'veiculos:editar') || can(sessao, 'integracoes:gerir');
}

/** Cidade/UF da filial na tela: só gestão de frota. */
export function podeEditarMapa(sessao: Pick<Sessao, 'roles' | 'scopes'> | null): boolean {
  return can(sessao, 'veiculos:editar');
}

export const TAMANHO_MAXIMO = 5 * 1024 * 1024;

export const UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;

/** Extensões aceitas por fonte: `.csv` só no mapa de unidades. */
export function extensoesAceitas(fonte: FontePlanilha): string[] {
  return fonte === 'planilha_unidades' ? ['.xlsx', '.csv'] : ['.xlsx'];
}

export interface DadosEnvio {
  arquivo: File;
  fonte: FontePlanilha;
  ano?: number;
  filialId?: string;
  valores?: ValoresPlanilha;
  empresaId?: string;
}

type Lido<T> = { ok: true; dados: T } | { ok: false; mensagem: string };

const texto = (v: FormDataEntryValue | null) =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;

const arquivoSchema = z
  .instanceof(File, { message: 'Escolha o arquivo.' })
  .refine((f) => f.size > 0, 'Escolha o arquivo.')
  .refine((f) => f.size <= TAMANHO_MAXIMO, 'Arquivo acima de 5 MB.');

const orcamentoSchema = z.object({
  ano: z.coerce
    .number({ message: 'Informe o ano.' })
    .int('Informe o ano.')
    .min(2020, 'Ano entre 2020 e 2100.')
    .max(2100, 'Ano entre 2020 e 2100.'),
  filialId: z.uuid({ message: 'Escolha a filial.' }),
  valores: z.enum(VALORES_PLANILHA, { message: 'Diga se os valores são previstos ou realizados.' }),
});

export function lerEnvio(form: FormData): Lido<DadosEnvio> {
  const fonte = z.enum(FONTES_PLANILHA).safeParse(form.get('fonte'));
  if (!fonte.success) return { ok: false, mensagem: 'Escolha o tipo de arquivo.' };
  const arquivo = arquivoSchema.safeParse(form.get('arquivo'));
  if (!arquivo.success) return { ok: false, mensagem: arquivo.error.issues[0]!.message };
  const aceitas = extensoesAceitas(fonte.data);
  const nome = arquivo.data.name.toLowerCase();
  if (!aceitas.some((e) => nome.endsWith(e))) {
    return {
      ok: false,
      mensagem:
        aceitas.length > 1 ? 'Envie um arquivo .xlsx ou .csv.' : 'Envie uma planilha .xlsx.',
    };
  }
  const dados: DadosEnvio = { arquivo: arquivo.data, fonte: fonte.data };

  if (fonte.data === 'planilha_orcamento') {
    const campos = orcamentoSchema.safeParse({
      ano: texto(form.get('ano')),
      filialId: texto(form.get('filial_id')),
      valores: texto(form.get('valores')) ?? 'previsto',
    });
    if (!campos.success) return { ok: false, mensagem: campos.error.issues[0]!.message };
    Object.assign(dados, campos.data);
  }
  if (fonte.data === 'planilha_pessoas') {
    const empresa = z.uuid().safeParse(texto(form.get('empresa_id')));
    if (!empresa.success) return { ok: false, mensagem: 'Escolha a empresa.' };
    dados.empresaId = empresa.data;
  }
  return { ok: true, dados };
}

/** Multipart da API (campos em snake_case). */
export function montarMultipart(dados: DadosEnvio, aplicar: boolean): FormData {
  const f = new FormData();
  f.set('arquivo', dados.arquivo, dados.arquivo.name);
  f.set('fonte', dados.fonte);
  f.set('aplicar', String(aplicar));
  if (dados.ano !== undefined) f.set('ano', String(dados.ano));
  if (dados.filialId) f.set('filial_id', dados.filialId);
  if (dados.valores) f.set('valores', dados.valores);
  if (dados.empresaId) f.set('empresa_id', dados.empresaId);
  return f;
}

const cidadeFilialSchema = z.object({
  id: z.uuid({ message: 'Filial inválida.' }),
  cidade: z
    .string({ message: 'Informe a cidade.' })
    .trim()
    .min(1, 'Informe a cidade.')
    .max(80, 'Cidade com até 80 caracteres.'),
  uf: z.enum(UFS, { message: 'Escolha a UF.' }),
});
export type CidadeFilial = z.output<typeof cidadeFilialSchema>;

export function lerCidadeFilial(form: FormData): Lido<CidadeFilial> {
  const r = cidadeFilialSchema.safeParse({
    id: form.get('id') ?? undefined,
    cidade: form.get('cidade') ?? undefined,
    uf: typeof form.get('uf') === 'string' ? String(form.get('uf')).toUpperCase() : undefined,
  });
  return r.success
    ? { ok: true, dados: r.data }
    : { ok: false, mensagem: r.error.issues[0]!.message };
}
