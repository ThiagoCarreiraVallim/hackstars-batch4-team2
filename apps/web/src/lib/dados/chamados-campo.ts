// Abertura de chamado pelo condutor no /campo (M4, F08). Mock: entra na lista em memória do
// quadro da gestão (D6), validado com zod. Troca futura: POST /chamados (multipart com foto e
// áudio opcionais) e GET /chamados/:numero, com as mesmas assinaturas e a resposta validada
// pelo chamadoSchema de @frota/domain.
import { chamadoSchema, placaSchema, type Chamado } from '@frota/domain';
import { z } from 'zod';
import { AGORA } from './__fixtures__/frota';
import { incluirChamado, proximoNumeroChamado } from './operacao';
import { listarVeiculos } from './veiculos';

export interface CategoriaCampo {
  id: string;
  rotulo: string;
  /** Grupo do quadro da gestão (D6). */
  grupo: string;
  prioridade: Chamado['prioridade'];
  /** Prazo de resposta em texto ("30 min"). */
  prazo: string;
  slaHoras: number;
}

/** As 6 categorias da grade do M4, com a prioridade e o prazo de resposta de cada uma. */
export const CATEGORIAS_CAMPO = [
  { id: 'pneu', rotulo: 'Pneu', grupo: 'Pneus', prioridade: 'alta', prazo: '30 min', slaHoras: 1 },
  {
    id: 'pane',
    rotulo: 'Pane / não liga',
    grupo: 'Manutenção',
    prioridade: 'alta',
    prazo: '30 min',
    slaHoras: 1,
  },
  {
    id: 'dano',
    rotulo: 'Batida ou dano',
    grupo: 'Danos',
    prioridade: 'media',
    prazo: '4 h',
    slaHoras: 4,
  },
  {
    id: 'luz',
    rotulo: 'Luz no painel',
    grupo: 'Manutenção',
    prioridade: 'media',
    prazo: '24 h',
    slaHoras: 24,
  },
  {
    id: 'abastecimento',
    rotulo: 'Abastecimento',
    grupo: 'Abastecimento',
    prioridade: 'media',
    prazo: '2 h',
    slaHoras: 2,
  },
  {
    id: 'outro',
    rotulo: 'Outro',
    grupo: 'Outros',
    prioridade: 'baixa',
    prazo: '48 h',
    slaHoras: 48,
  },
] as const satisfies readonly CategoriaCampo[];

export type IdCategoriaCampo = (typeof CATEGORIAS_CAMPO)[number]['id'];

const IDS = CATEGORIAS_CAMPO.map((c) => c.id) as [IdCategoriaCampo, ...IdCategoriaCampo[]];

export const ROTULO_PRIORIDADE: Record<Chamado['prioridade'], string> = {
  baixa: 'baixa',
  media: 'média',
  alta: 'alta',
  critica: 'crítica',
};

/** "Prioridade alta: a gestão de frota responde em até 30 min." */
export function textoPrioridade(c: Pick<CategoriaCampo, 'prioridade' | 'prazo'>): string {
  return `Prioridade ${ROTULO_PRIORIDADE[c.prioridade]}: a gestão de frota responde em até ${c.prazo}.`;
}

export const LIMITE_FOTO_BYTES = 8_000_000;
export const LIMITE_AUDIO_BYTES = 900_000;

const coordenada = (min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().min(min).max(max).nullable());

const anexo = (prefixo: string, limite: number, mensagem: string) =>
  z
    .object({
      tipo: z.string().startsWith(prefixo, mensagem),
      bytes: z.number().int().positive().max(limite, mensagem),
    })
    .nullable()
    .default(null);

/** Entrada do formulário (strings do FormData + metadados dos anexos). Mensagens em pt-BR. */
export const entradaChamadoCampoSchema = z
  .object({
    placa: placaSchema,
    categoria: z.enum(IDS, { error: 'Escolha o que aconteceu.' }),
    descricao: z.string().trim().max(500, 'Use no máximo 500 letras.').default(''),
    gps: z.enum(['ok', 'negado', 'indisponivel']).default('indisponivel'),
    latitude: coordenada(-90, 90),
    longitude: coordenada(-180, 180),
    precisao: coordenada(0, 100_000),
    foto: anexo('image/', LIMITE_FOTO_BYTES, 'A foto precisa ser imagem de até 8 MB.'),
    audio: anexo('audio/', LIMITE_AUDIO_BYTES, 'O áudio precisa ter até 1 minuto.'),
  })
  .transform((e) =>
    e.gps === 'ok' && e.latitude !== null && e.longitude !== null
      ? e
      : {
          ...e,
          gps: e.gps === 'ok' ? ('indisponivel' as const) : e.gps,
          latitude: null,
          longitude: null,
          precisao: null,
        },
  );

/** Entrada ainda não validada (vem do formulário): o schema decide o que vale. */
export type EntradaChamadoCampo = Partial<
  Record<keyof z.input<typeof entradaChamadoCampoSchema>, unknown>
>;

export interface ChamadoCampo {
  numero: number;
  codigo: string;
  placa: string;
  filial: string | null;
  categoria: CategoriaCampo;
  descricao: string;
  responsavel: string;
  avisoRespostas: string;
  /** O ponto exato fica no servidor; a tela do condutor só diz se foi gravado (R6). */
  gps: 'ok' | 'negado' | 'indisponivel';
  foto: boolean;
  audio: boolean;
  abertoEm: Date;
  simulado: true;
}

export type ResultadoChamadoCampo =
  { ok: true; chamado: ChamadoCampo } | { ok: false; erros: Record<string, string> };

const idChamado = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

let abertos = new Map<number, ChamadoCampo>();

/** POST /chamados (canal "formulario"): valida, grava no quadro e devolve o código. */
export async function abrirChamadoCampo(
  entrada: EntradaChamadoCampo,
  abertoPor: string,
): Promise<ResultadoChamadoCampo> {
  const r = entradaChamadoCampoSchema.safeParse(entrada);
  if (!r.success) {
    const erros: Record<string, string> = {};
    for (const i of r.error.issues) erros[String(i.path[0] ?? 'form')] ??= i.message;
    return { ok: false, erros };
  }
  const e = r.data;
  const veiculo = (await listarVeiculos()).find((v) => v.placa === e.placa);
  if (!veiculo) return { ok: false, erros: { placa: 'Veículo não encontrado na frota.' } };
  const categoria = CATEGORIAS_CAMPO.find((c) => c.id === e.categoria)!;
  const numero = await proximoNumeroChamado();
  const descricao = e.descricao || categoria.rotulo;
  const base = chamadoSchema.parse({
    id: idChamado(numero),
    veiculoId: veiculo.id,
    abertoPor,
    canal: 'formulario',
    categoria: categoria.grupo,
    prioridade: categoria.prioridade,
    status: 'aberto',
    slaHoras: categoria.slaHoras,
    responsavel: null,
    descricao,
    abertoEm: AGORA,
  });
  await incluirChamado({
    ...base,
    numero,
    titulo: descricao.length > 60 ? `${descricao.slice(0, 57)}...` : descricao,
    placa: veiculo.placa,
    filial: veiculo.filial,
    coluna: 'novo',
    prazo: `responder em ${categoria.prazo}`,
    slaRestante: categoria.slaHoras,
  });
  const chamado: ChamadoCampo = {
    numero,
    codigo: `#${numero}`,
    placa: veiculo.placa,
    filial: veiculo.filial,
    categoria,
    descricao,
    responsavel: 'Gestão de frota',
    avisoRespostas: 'WhatsApp e app',
    gps: e.gps,
    foto: e.foto !== null,
    audio: e.audio !== null,
    abertoEm: AGORA,
    simulado: true,
  };
  abertos.set(numero, chamado);
  return { ok: true, chamado };
}

/** GET /chamados/:numero (só os abertos pelo app nesta sessão do mock). */
export async function obterChamadoCampo(numero: number): Promise<ChamadoCampo | null> {
  return abertos.get(numero) ?? null;
}

/** Só para testes. */
export function reiniciarChamadosCampo(): void {
  abertos = new Map();
}
