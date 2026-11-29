'use server';

// Server Action da troca de veículo do /campo (vSwitch). Grava o cookie `frotai_campo_veiculo`
// (httpOnly, sameSite=lax, 30 dias) só se o veículo for mesmo da pessoa da sessão.
import { obterCampoApi } from './api';
import {
  COOKIE_VEICULO_CAMPO,
  IDADE_COOKIE_VEICULO_S,
  carregarContextoCampo,
  veiculoDaPessoa,
} from './contexto';

export async function trocarVeiculo(veiculoId: string): Promise<{ ok: boolean }> {
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  const ctx = await carregarContextoCampo({
    api: obterCampoApi('acao'),
    veiculoCookie: jar.get(COOKIE_VEICULO_CAMPO)?.value,
  });
  const id = veiculoDaPessoa(ctx, veiculoId);
  if (!id) return { ok: false };
  jar.set(COOKIE_VEICULO_CAMPO, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: IDADE_COOKIE_VEICULO_S,
  });
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/campo', 'layout');
  return { ok: true };
}
