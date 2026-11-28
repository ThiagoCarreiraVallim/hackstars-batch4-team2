// Ordens de serviço (OS) cadastradas À MÃO pela gestão (decisão do cliente, 28/11): a OS liga
// o serviço ao veículo e, se houver, ao chamado de origem. Também alimenta a conciliação de km.
// Mock: lista em memória do processo, validada com zod. Troca futura: GET/POST /ordens-servico
// na API (mesmas assinaturas; a resposta passa pelo mesmo schema).
import { MANUTENCAO_TIPOS, manutencaoSchema, placaSchema, type Manutencao } from '@frota/domain';
import { z } from 'zod';
import { AGORA } from './__fixtures__/frota';
import { listarVeiculos } from './veiculos';

export const TIPO_OS_ROTULOS: Record<(typeof MANUTENCAO_TIPOS)[number], string> = {
  preventiva: 'Preventiva',
  corretiva: 'Corretiva',
  revisao: 'Revisão',
  pneus: 'Pneus',
  sinistro: 'Sinistro',
};

/** Entrada do formulário (strings do FormData). Mensagens em pt-BR para a tela. */
export const entradaOsSchema = z.object({
  placa: placaSchema,
  tipo: z.enum(MANUTENCAO_TIPOS, { error: 'Escolha o tipo de serviço.' }),
  descricao: z.string().trim().min(3, 'Descreva o serviço (mínimo 3 letras).').max(500),
  prestador: z
    .string()
    .trim()
    .max(120)
    .transform((v) => v || null),
  custo: z.coerce
    .number({ error: 'Valor inválido.' })
    .nonnegative('O valor não pode ser negativo.'),
  km: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ''))
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int().nonnegative().nullable()),
  data: z.coerce.date({ error: 'Data inválida.' }),
  chamado: z
    .string()
    .trim()
    .transform((v) => (v ? Number(v.replace('#', '')) : null))
    .pipe(z.number().int().positive().nullable()),
});

export interface OrdemServico extends Manutencao {
  numero: number;
  placa: string;
  chamadoNumero: number | null;
  origem: 'manual';
  criadoPor: string;
  criadoEm: Date;
}

export type ResultadoOs =
  | { ok: true; os: OrdemServico }
  | { ok: false; erros: Partial<Record<keyof z.input<typeof entradaOsSchema>, string>> };

const idOs = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;

const SEMENTE: Omit<OrdemServico, 'id' | 'veiculoId'>[] = [
  {
    numero: 1042,
    placa: 'QBX4F21',
    tipo: 'revisao',
    descricao: 'Revisão 80.000 km',
    prestador: 'Oficina credenciada Localiza',
    custo: 1240,
    km: 80_112,
    data: new Date('2026-11-18T09:00:00-04:00'),
    chamadoNumero: null,
    origem: 'manual',
    criadoPor: 'Ana Ribeiro',
    criadoEm: new Date('2026-11-18T09:30:00-04:00'),
  },
  {
    numero: 1043,
    placa: 'QBX4F21',
    tipo: 'corretiva',
    descricao: 'Diagnóstico da luz de injeção',
    prestador: 'Oficina credenciada Localiza',
    custo: 0,
    km: 84_290,
    data: new Date('2026-11-27T08:00:00-04:00'),
    chamadoNumero: 312,
    origem: 'manual',
    criadoPor: 'Ana Ribeiro',
    criadoEm: new Date('2026-11-27T08:10:00-04:00'),
  },
];

let ordens: OrdemServico[] | undefined;

async function carregar(): Promise<OrdemServico[]> {
  if (!ordens) {
    const veiculos = await listarVeiculos();
    ordens = SEMENTE.map((o) => {
      const veiculoId = veiculos.find((v) => v.placa === o.placa)!.id;
      return { ...o, ...manutencaoSchema.parse({ ...o, id: idOs(o.numero), veiculoId }) };
    });
  }
  return ordens;
}

/** OS mais recentes primeiro. */
export async function listarOrdensServico(
  filtro: { placa?: string } = {},
): Promise<OrdemServico[]> {
  return (await carregar())
    .filter((o) => !filtro.placa || o.placa === filtro.placa)
    .sort((a, b) => b.numero - a.numero);
}

/** Cadastro manual de OS. Valida a entrada e exige veículo conhecido. */
export async function criarOrdemServico(
  entrada: Record<string, string>,
  criadoPor: string,
): Promise<ResultadoOs> {
  const r = entradaOsSchema.safeParse(entrada);
  if (!r.success) {
    const erros: Record<string, string> = {};
    for (const i of r.error.issues) erros[String(i.path[0])] ??= i.message;
    return { ok: false, erros };
  }
  const veiculo = (await listarVeiculos()).find((v) => v.placa === r.data.placa);
  if (!veiculo) return { ok: false, erros: { placa: 'Placa não encontrada na frota.' } };
  const lista = await carregar();
  const numero = Math.max(...lista.map((o) => o.numero)) + 1;
  const base = manutencaoSchema.parse({
    id: idOs(numero),
    veiculoId: veiculo.id,
    tipo: r.data.tipo,
    descricao: r.data.descricao,
    prestador: r.data.prestador,
    custo: r.data.custo,
    km: r.data.km,
    data: r.data.data,
  });
  const os: OrdemServico = {
    ...base,
    numero,
    placa: veiculo.placa,
    chamadoNumero: r.data.chamado,
    origem: 'manual',
    criadoPor,
    criadoEm: AGORA,
  };
  lista.push(os);
  return { ok: true, os };
}

/** Só para testes: volta a lista para a semente. */
export function reiniciarOrdensServico(): void {
  ordens = undefined;
}
