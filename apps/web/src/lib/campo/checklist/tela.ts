// Dados da tela /campo/checklist no servidor: qual veículo, o modelo vigente e a situação da
// semana (C2). Veículo: ?veiculo_id= → cookie frotai_campo_veiculo → 1º veículo do condutor.
import { can, type AuthUser } from '@frota/auth';
import {
  ApiError,
  condutorAtual,
  type ChecklistCampoApi,
  type ModeloCampo,
  type VeiculoCampo,
} from './api';
import { obterSituacaoSemana, type SituacaoSemana } from './semana';

export const COOKIE_VEICULO = 'frotai_campo_veiculo';

export type Tela =
  | { tipo: 'sem_permissao' }
  | { tipo: 'erro' }
  | { tipo: 'sem_veiculo' }
  | { tipo: 'sem_modelo' }
  | {
      tipo: 'ok';
      veiculo: VeiculoCampo;
      modelo: ModeloCampo;
      situacao: SituacaoSemana;
      condutorId: string | null;
    };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function carregarTela(entrada: {
  sessao: AuthUser | null;
  api: ChecklistCampoApi;
  veiculoUrl?: string;
  veiculoCookie?: string;
  env?: Record<string, string | undefined>;
  agora?: Date;
}): Promise<Tela> {
  if (!can(entrada.sessao, 'checklists:criar')) return { tipo: 'sem_permissao' };
  const { api } = entrada;
  try {
    const condutorId = await condutorAtual(api, entrada.env);
    const escolhido = [entrada.veiculoUrl, entrada.veiculoCookie].find((v) => v && UUID.test(v));
    let veiculo = escolhido ? await api.veiculo(escolhido) : null;
    if (!veiculo && condutorId) veiculo = (await api.veiculosDoCondutor(condutorId))[0] ?? null;
    if (!veiculo) return { tipo: 'sem_veiculo' };
    const modelo = await api.modeloVigente();
    if (!modelo) return { tipo: 'sem_modelo' };
    const situacao = await obterSituacaoSemana(api, veiculo, entrada.agora);
    return { tipo: 'ok', veiculo, modelo, situacao, condutorId };
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return { tipo: 'sem_permissao' };
    return { tipo: 'erro' };
  }
}
