// Cadastros de subunidades (filial, departamento, centro de custo) usados em filtros e
// agrupamentos (VALIDACAO-CLIENTE §3.5). Mock em memória, validado com zod. As regras de
// abastecimento (F14) já vêm da API: src/lib/configuracoes. Troca futura: GET/POST /subunidades.
import { z } from 'zod';
import { departamentos, filiais, veiculos } from './__fixtures__/frota';
import { EMPRESAS_GRUPO, empresaDaCidade } from './veiculos';

export type Erros = Record<string, string>;

// --- subunidades ------------------------------------------------------------------------

export const TIPOS_SUBUNIDADE = ['empresa', 'filial', 'departamento', 'centro_custo'] as const;
export type TipoSubunidade = (typeof TIPOS_SUBUNIDADE)[number];

export const TIPO_SUBUNIDADE_ROTULOS: Record<TipoSubunidade, { rotulo: string; plural: string }> = {
  empresa: { rotulo: 'Empresa do grupo', plural: 'Empresas' },
  filial: { rotulo: 'Filial', plural: 'Filiais' },
  departamento: { rotulo: 'Departamento', plural: 'Departamentos' },
  centro_custo: { rotulo: 'Centro de custo', plural: 'Centros de custo' },
};

export const subunidadeSchema = z.object({
  tipo: z.enum(TIPOS_SUBUNIDADE, { error: 'Escolha o tipo.' }),
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,20}$/, 'Código com 2 a 20 letras, números ou hífen.'),
  nome: z.string().trim().min(2, 'Nome com pelo menos 2 letras.').max(80),
});

export interface Subunidade extends z.infer<typeof subunidadeSchema> {
  id: string;
  veiculos: number | null;
}

const sigla = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[^A-Za-z ]/g, '')
    .split(' ')
    .filter((p) => p.length > 2)
    .map((p) => p.slice(0, 3))
    .join('')
    .toUpperCase()
    .slice(0, 6);

function semente(): Subunidade[] {
  const cidade = new Map(filiais.map((f) => [f.id, f.cidade]));
  return [
    ...EMPRESAS_GRUPO.map((e, i) => ({
      id: `00000000-0000-4000-a100-${String(i + 1).padStart(12, '0')}`,
      tipo: 'empresa' as const,
      codigo: e.id.toUpperCase(),
      nome: e.nome,
      veiculos: veiculos.filter((v) => empresaDaCidade(cidade.get(v.filialId)!) === e.id).length,
    })),
    ...filiais.map((f) => ({
      id: f.id,
      tipo: 'filial' as const,
      codigo: `FIL-${sigla(f.cidade)}`,
      nome: f.cidade,
      veiculos: veiculos.filter((v) => v.filialId === f.id).length,
    })),
    ...departamentos.map((d) => ({
      id: d.id,
      tipo: 'departamento' as const,
      codigo: d.codigo.toUpperCase().slice(0, 6),
      nome: d.nome,
      veiculos: veiculos.filter((v) => v.departamentoId === d.id).length,
    })),
    ...[
      // Áreas da planilha de custo operacional do cliente (orçado × realizado).
      ['CC-ADM', 'ADM'],
      ['CC-CORP', 'Corporativo'],
      ['CC-DIG', 'Negócios Digitais'],
      ['CC-MAQ', 'Máquinas'],
      ['CC-PEC', 'Peças'],
      ['CC-SRV', 'Serviços'],
    ].map(([codigo, nome], i) => ({
      id: `00000000-0000-4000-a000-${String(i + 1).padStart(12, '0')}`,
      tipo: 'centro_custo' as const,
      codigo: codigo!,
      nome: nome!,
      veiculos: null,
    })),
  ];
}

let subunidades: Subunidade[] | undefined;

export async function listarSubunidades(tipo?: TipoSubunidade): Promise<Subunidade[]> {
  subunidades ??= semente();
  return subunidades.filter((s) => !tipo || s.tipo === tipo);
}

export async function cadastrarSubunidade(
  entrada: Record<string, string>,
): Promise<{ ok: true; subunidade: Subunidade } | { ok: false; erros: Erros }> {
  const r = subunidadeSchema.safeParse(entrada);
  if (!r.success) {
    const erros: Erros = {};
    for (const i of r.error.issues) erros[String(i.path[0])] ??= i.message;
    return { ok: false, erros };
  }
  const lista = await listarSubunidades();
  if (lista.some((s) => s.tipo === r.data.tipo && s.codigo === r.data.codigo))
    return { ok: false, erros: { codigo: 'Já existe uma subunidade com este código.' } };
  const n = lista.filter((s) => s.id.startsWith('00000000-0000-4000-b')).length + 1;
  const subunidade: Subunidade = {
    ...r.data,
    id: `00000000-0000-4000-b000-${String(n).padStart(12, '0')}`,
    veiculos: 0,
  };
  subunidades!.push(subunidade);
  return { ok: true, subunidade };
}

/** Só para testes. */
export function reiniciarConfiguracoes(): void {
  subunidades = undefined;
}
