'use server';

// Server Actions dos cadastros da gestão (mock em memória até a API existir). A permissão é
// checada aqui, no servidor; esconder o formulário não basta.
import { can, type Scope } from '@frota/auth';
import {
  cadastrarSubunidade,
  criarOrdemServico,
  salvarRegrasAbastecimento,
  TIPO_SUBUNIDADE_ROTULOS,
} from './dados';
import type { EstadoForm } from './estado-form';
import { formatarPlaca } from './formatar';
import { obterSessao } from './sessao';

const campos = (form: FormData): Record<string, string> =>
  Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === 'string'),
  );

async function autor(escopo: Scope): Promise<string | null> {
  const sessao = await obterSessao();
  return can(sessao, escopo) ? sessao!.nome : null;
}

async function revalidar(caminho: string) {
  const { revalidatePath } = await import('next/cache');
  revalidatePath(caminho);
}

const SEM_PERMISSAO: EstadoForm = {
  ok: false,
  mensagem: 'Seu perfil não pode fazer este cadastro.',
};
const CONFIRA = 'Confira os campos marcados.';

export async function acaoCadastrarOs(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const nome = await autor('manutencoes:editar');
  if (!nome) return SEM_PERMISSAO;
  const r = await criarOrdemServico(campos(form), nome);
  if (!r.ok) return { ok: false, mensagem: CONFIRA, erros: r.erros };
  await revalidar('/chamados');
  return { ok: true, mensagem: `OS #${r.os.numero} cadastrada para ${formatarPlaca(r.os.placa)}.` };
}

export async function acaoSalvarRegras(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const nome = await autor('veiculos:editar');
  if (!nome) return SEM_PERMISSAO;
  const r = await salvarRegrasAbastecimento(campos(form), nome);
  if (!r.ok) return { ok: false, mensagem: CONFIRA, erros: r.erros };
  await revalidar('/configuracoes');
  return { ok: true, mensagem: `Regras salvas por ${nome}. Valem a partir de agora.` };
}

export async function acaoCadastrarSubunidade(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const nome = await autor('veiculos:editar');
  if (!nome) return SEM_PERMISSAO;
  const r = await cadastrarSubunidade(campos(form));
  if (!r.ok) return { ok: false, mensagem: CONFIRA, erros: r.erros };
  await revalidar('/configuracoes');
  const tipo = TIPO_SUBUNIDADE_ROTULOS[r.subunidade.tipo].rotulo;
  return {
    ok: true,
    mensagem: `${tipo} ${r.subunidade.codigo} · ${r.subunidade.nome} cadastrada.`,
  };
}
