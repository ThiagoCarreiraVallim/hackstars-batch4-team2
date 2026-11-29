// "Peguei / devolvi / passar" do /campo (M5) pela API: peguei = POST /utilizacoes (saida),
// devolvi = POST /utilizacoes (retorno), passar = POST /posses/passagem. Quem é o condutor e
// qual é o veículo vêm SEMPRE da sessão (contexto do /campo), nunca do formulário.
import { NIVEIS_COMBUSTIVEL } from '@frota/domain';
import { ZodError, z } from 'zod';
import type { EstadoForm } from '../estado-form';
import { formatarPlaca } from '../formatar';
import { ApiError, type CampoApi, type CondutorVeiculoCampo, type PosseCampo } from './api';

export const MODOS_PASSAGEM = ['peguei', 'devolvi', 'passar'] as const;
export type ModoPassagem = (typeof MODOS_PASSAGEM)[number];

export const ROTULOS_MODO: Record<ModoPassagem, { rotulo: string; sub: string }> = {
  peguei: { rotulo: 'Peguei o veículo', sub: 'começa o seu período de uso' },
  devolvi: { rotulo: 'Devolvi o veículo', sub: 'encerra o seu período de uso' },
  passar: { rotulo: 'Passar a outro condutor', sub: 'os dois confirmam no mesmo celular' },
};

export const ROTULOS_COMBUSTIVEL: Record<(typeof NIVEIS_COMBUSTIVEL)[number], string> = {
  R: 'Reserva',
  '1/4': '1/4',
  '1/2': '1/2',
  '3/4': '3/4',
  C: 'Cheio',
};

export const lerModo = (q: Record<string, string | string[] | undefined>): ModoPassagem =>
  MODOS_PASSAGEM.find((m) => m === q.modo) ?? 'peguei';

export const hrefModo = (modo: ModoPassagem) => `/campo/passagem?modo=${modo}`;

export interface CandidatoPassagem {
  id: string;
  nome: string;
  /** "válida até 08/2029", "vence em 30 dias", "vencida", "validade não informada". */
  validade: string;
  podeReceber: boolean;
  tom: 'ok' | 'atencao' | 'critico' | 'neutro';
  selo: string;
}

/** "2029-08-15" → "08/2029". */
const mesAno = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Selo e aptidão de cada vinculado (CNH vencida não recebe; a API confere de novo). */
export function candidato(c: CondutorVeiculoCampo): CandidatoPassagem {
  const base = { id: c.pessoaId, nome: c.nome };
  switch (c.cnhSituacao) {
    case 'vencida':
      return {
        ...base,
        validade: c.cnhValidade ? `vencida em ${mesAno(c.cnhValidade)}` : 'vencida',
        podeReceber: false,
        tom: 'critico',
        selo: 'Não pode dirigir',
      };
    case 'vence_30d':
      return {
        ...base,
        validade: c.cnhValidade ? `vence em ${mesAno(c.cnhValidade)}` : 'vence em breve',
        podeReceber: true,
        tom: 'atencao',
        selo: 'Pode · CNH vence',
      };
    case 'valida':
      return {
        ...base,
        validade: c.cnhValidade ? `válida até ${mesAno(c.cnhValidade)}` : 'válida',
        podeReceber: true,
        tom: 'ok',
        selo: 'Pode receber',
      };
    default:
      return {
        ...base,
        validade: 'validade não informada',
        podeReceber: true,
        tom: 'neutro',
        selo: 'Pode · confira a CNH',
      };
  }
}

export interface DadosPassagem {
  veiculo: { id: string; placa: string; descricao: string; kmAtual: number };
  /** Com quem o veículo está agora; `comVoce` = é a pessoa da sessão. */
  posse: (PosseCampo & { comVoce: boolean }) | null;
  /** Vinculados ao veículo, sem a pessoa da sessão. */
  candidatos: CandidatoPassagem[];
}

export type CargaPassagem =
  { ok: true; dados: DadosPassagem } | { ok: false; proibido: boolean; mensagem: string };

export async function carregarPassagem(
  api: Pick<CampoApi, 'posseAberta' | 'condutoresDoVeiculo'>,
  ctx: {
    condutorId: string;
    veiculo: { id: string; placa: string; marca: string | null; modelo: string; kmAtual: number };
  },
): Promise<CargaPassagem> {
  const { veiculo: v } = ctx;
  try {
    const [posse, vinculados] = await Promise.all([
      api.posseAberta(v.id),
      api.condutoresDoVeiculo(v.id),
    ]);
    return {
      ok: true,
      dados: {
        veiculo: {
          id: v.id,
          placa: v.placa,
          descricao: [v.marca, v.modelo].filter(Boolean).join(' '),
          kmAtual: v.kmAtual,
        },
        posse: posse ? { ...posse, comVoce: posse.condutorId === ctx.condutorId } : null,
        candidatos: vinculados.filter((c) => c.pessoaId !== ctx.condutorId).map(candidato),
      },
    };
  } catch (e) {
    if (e instanceof ApiError) {
      return { ok: false, proibido: e.status === 403, mensagem: e.message };
    }
    if (e instanceof ZodError) {
      return { ok: false, proibido: false, mensagem: 'A API respondeu fora do formato esperado.' };
    }
    throw e;
  }
}

/** Aviso do topo conforme o modo e com quem o veículo está (a API decide de verdade). */
export function avisoPassagem(modo: ModoPassagem, posse: DadosPassagem['posse']): string | null {
  if (modo === 'peguei' && posse?.comVoce) return 'O veículo já está com você.';
  if (modo === 'devolvi' && !posse?.comVoce) {
    return 'O veículo não está com você: a devolução fica registrada, mas a posse não muda.';
  }
  if (modo === 'passar' && !posse?.comVoce) {
    return 'Só quem está com o veículo pode passá-lo. Use "Peguei o veículo" primeiro.';
  }
  return null;
}

const marcado = z.literal('on', { error: 'Confirme para continuar.' });
const texto = (msg: string) => z.string().trim().min(3, msg).max(500, 'Use no máximo 500 letras.');

const comum = {
  chave: z.uuid({ error: 'Recarregue a página e tente de novo.' }),
  km: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ''))
    .pipe(z.string().min(1, 'Informe o hodômetro.'))
    .transform(Number)
    .pipe(z.number().int().max(5_000_000, 'Hodômetro inválido.')),
  combustivel: z.enum(NIVEIS_COMBUSTIVEL, { error: 'Marque o combustível no tanque.' }),
};

export const entradaPassagemSchema = z.discriminatedUnion('modo', [
  z.object({
    modo: z.literal('peguei'),
    ...comum,
    itinerario: texto('Diga para onde vai (mínimo 3 letras).'),
    finalidade: texto('Diga para que vai usar (mínimo 3 letras).'),
  }),
  z.object({ modo: z.literal('devolvi'), ...comum, declaracao: marcado }),
  z.object({
    modo: z.literal('passar'),
    ...comum,
    para: z.string({ error: 'Escolha quem vai receber.' }).min(1, 'Escolha quem vai receber.'),
    confirmaEntrega: marcado,
    confirmaRecebe: marcado,
  }),
]);
export type EntradaPassagem = z.output<typeof entradaPassagemSchema>;

export type ResultadoPassagem = EstadoForm & { modo?: ModoPassagem };

const MENSAGENS: Record<ModoPassagem, (placa: string, quem?: string) => string> = {
  peguei: (placa) => `Pronto: seu período de uso do ${placa} começou agora.`,
  devolvi: (placa) => `Pronto: seu período de uso do ${placa} foi encerrado.`,
  passar: (placa, quem) => `Pronto: ${quem ?? 'o outro condutor'} está com o ${placa} desde agora.`,
};

/**
 * Valida o formulário e grava na API. `quem recebe` precisa estar entre os vinculados que
 * podem dirigir; a API confere área, posse e CNH de novo.
 */
export async function registrarPassagem(
  api: Pick<CampoApi, 'registrarUtilizacao' | 'passarVeiculo'>,
  ctx: {
    condutorId: string;
    veiculo: { id: string; placa: string };
    candidatos: CandidatoPassagem[];
  },
  campos: Record<string, string>,
): Promise<ResultadoPassagem> {
  const r = entradaPassagemSchema.safeParse(campos);
  if (!r.success) {
    const erros: Record<string, string> = {};
    for (const i of r.error.issues) erros[String(i.path[0] ?? 'modo')] ??= i.message;
    return { ok: false, mensagem: 'Confira os campos marcados.', erros };
  }
  const e = r.data;
  const placa = formatarPlaca(ctx.veiculo.placa);
  try {
    if (e.modo === 'passar') {
      const recebe = ctx.candidatos.find((c) => c.id === e.para && c.podeReceber);
      if (!recebe) {
        return {
          ok: false,
          mensagem: 'Confira os campos marcados.',
          erros: { para: 'Escolha alguém vinculado ao veículo que possa dirigir.' },
        };
      }
      await api.passarVeiculo({
        veiculo_id: ctx.veiculo.id,
        para_condutor_id: recebe.id,
        km: e.km,
      });
      return { ok: true, modo: e.modo, mensagem: MENSAGENS.passar(placa, recebe.nome) };
    }
    await api.registrarUtilizacao(
      {
        veiculo_id: ctx.veiculo.id,
        condutor_id: ctx.condutorId,
        tipo: e.modo === 'peguei' ? 'saida' : 'retorno',
        km: e.km,
        combustivel: e.combustivel,
        origem: 'web',
        ...(e.modo === 'peguei'
          ? { itinerario: e.itinerario, finalidade: e.finalidade }
          : { declaracao_devolucao: true }),
      },
      e.chave,
    );
    return { ok: true, modo: e.modo, mensagem: MENSAGENS[e.modo](placa) };
  } catch (erro) {
    if (erro instanceof ApiError) {
      return {
        ok: false,
        mensagem:
          erro.status === 403 && !erro.message
            ? 'Seu perfil não pode registrar isto.'
            : `Não deu para registrar: ${erro.message}`,
      };
    }
    throw erro;
  }
}
