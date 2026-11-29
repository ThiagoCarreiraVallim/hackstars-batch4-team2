// Aba Cadastro do /campo (opCad): cadastro único da pessoa, sempre mascarado. Esta tela nunca
// mostra CPF/CNH/telefone completos, nem com dados_pessoais:ler.
import { mascararCnh, mascararCpf, situacaoVencimento } from '@frota/domain';
import { formatarPlaca } from '../formatar';
import type { CampoApi, TelefoneCampo } from './api';
import type { ContextoOk } from './contexto';
import { carregarCrlv, type Crlv } from './crlv';
import { mascararTelefone } from './telefone';

/** Valor que já vem mascarado da API fica como está; valor completo é mascarado aqui. */
const jaMascarado = (v: string) => /[*•]/.test(v);

export function exibirCpf(cpf: string | null): string {
  if (!cpf) return 'sem CPF';
  return jaMascarado(cpf) ? cpf : mascararCpf(cpf);
}

export function exibirCnh(cnh: string | null): string {
  if (!cnh) return 'sem CNH';
  return jaMascarado(cnh) ? cnh : mascararCnh(cnh);
}

export type SeloCnh = { rotulo: string; tom: 'ok' | 'atencao' | 'critico' | 'neutro' };

/** Cadastrada / Vence em {n} dias / Vencida, pela regra de vencimentos (30 dias). */
export function seloCnh(validade: string | null, agora: Date): SeloCnh {
  const s = situacaoVencimento(validade ? new Date(`${validade}T00:00:00Z`) : null, agora);
  if (s.situacao === 'vencido') return { rotulo: 'Vencida', tom: 'critico' };
  if (s.situacao === 'vencendo') {
    const n = s.dias ?? 0;
    return {
      rotulo: n === 0 ? 'Vence hoje' : `Vence em ${n} ${n === 1 ? 'dia' : 'dias'}`,
      tom: 'atencao',
    };
  }
  if (s.situacao === 'sem_data') return { rotulo: 'Sem validade', tom: 'neutro' };
  return { rotulo: 'Cadastrada', tom: 'ok' };
}

/** "2026-03-10" → "03/2026". */
export const mesAno = (iso: string | null) =>
  iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : null;

export interface TelefoneExibido {
  id: string;
  mascarado: string;
  principal: boolean;
}

export function exibirTelefones(lista: TelefoneCampo[]): TelefoneExibido[] {
  return [...lista]
    .sort((a, b) => Number(b.principal) - Number(a.principal))
    .map((t) => ({ id: t.id, mascarado: mascararTelefone(t.telefone), principal: t.principal }));
}

export interface Cadastro {
  nome: string;
  departamento: string | null;
  filial: string | null;
  cpf: string;
  cnh: string;
  cnhValidade: string | null;
  seloCnh: SeloCnh;
  telefones: TelefoneExibido[] | null;
  veiculos: string[];
  crlv: Crlv | null;
  simulado: boolean;
}

export async function carregarCadastro(
  api: Pick<CampoApi, 'condutor' | 'telefones' | 'documentos'>,
  ctx: Pick<ContextoOk, 'condutorId' | 'departamento' | 'filial' | 'veiculos' | 'veiculoAtual'>,
  agora: Date,
): Promise<Cadastro> {
  const [condutor, telefones, crlv] = await Promise.allSettled([
    api.condutor(ctx.condutorId),
    api.telefones(ctx.condutorId),
    ctx.veiculoAtual ? carregarCrlv(api, ctx.veiculoAtual, agora) : Promise.resolve(null),
  ]);
  if (condutor.status === 'rejected') throw condutor.reason;
  const c = condutor.value;
  return {
    nome: c.nome,
    departamento: ctx.departamento,
    filial: ctx.filial ?? c.filial,
    cpf: exibirCpf(c.cpf),
    cnh: exibirCnh(c.cnh),
    cnhValidade: mesAno(c.cnhValidade),
    seloCnh: seloCnh(c.cnhValidade, agora),
    telefones: telefones.status === 'fulfilled' ? exibirTelefones(telefones.value) : null,
    veiculos: ctx.veiculos.map((v) => `${formatarPlaca(v.placa)} · ${v.modelo}`),
    crlv: crlv.status === 'fulfilled' ? crlv.value : null,
    simulado: c.simulado,
  };
}
