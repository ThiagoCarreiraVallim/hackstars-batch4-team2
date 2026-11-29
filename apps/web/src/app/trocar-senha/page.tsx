import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FormTrocaSenha } from '@/components/acesso/form-troca-senha';
import { LoginDividido } from '@/components/acesso/login-dividido';
import { obterAcessosApi } from '@/lib/acesso/cliente';
import { primeiroNome } from '@/lib/acesso/entrar';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Crie a sua senha' };
export const dynamic = 'force-dynamic';

export default async function TrocarSenhaPage() {
  const sessao = await obterSessao();
  if (!sessao || sessao.simulada) redirect('/');
  const me = await obterAcessosApi('pagina')
    .me()
    .catch(() => null);
  // sem senha temporária não há troca obrigatória (a troca voluntária pede a senha atual)
  if (!me?.trocarSenha) redirect('/');
  return (
    <LoginDividido>
      <FormTrocaSenha primeiroNome={primeiroNome(me.nome ?? sessao.nome)} />
    </LoginDividido>
  );
}
