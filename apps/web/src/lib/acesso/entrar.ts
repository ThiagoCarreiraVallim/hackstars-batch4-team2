// Regras de tela do login por celular (#56): máscara do celular, mensagens da API em pt-BR,
// opções do signIn do Logto e o desvio para a troca de senha. Sem I/O.
import { ehUsernameDePessoa } from '@frota/auth';
import { ehUsuarioTeste } from '../demo';
import type { RespostaIdentificar } from './api';

export const TROCAR_SENHA_PATH = '/trocar-senha';

/** Máscara enquanto digita: (65) 99999-9999 (ou 9999-9999 em fixo). */
export function mascararDigitacao(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const corte = resto.length > 8 ? 5 : 4;
  if (resto.length <= corte) return `(${ddd}) ${resto}`;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

export function erroCelular(valor: string): string | null {
  return valor.replace(/\D/g, '').length < 10 ? 'Digite o celular com DDD.' : null;
}

/** Hora local de Mato Grosso (HH:mm) para a mensagem de bloqueio. */
export function horaLocal(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Cuiaba',
  }).format(new Date(iso));
}

/** Texto da tela para cada situação da API (null = ok, segue para o Logto). */
export function mensagemIdentificar(r: RespostaIdentificar): string | null {
  switch (r.situacao) {
    case 'ok':
      return null;
    case 'nao_cadastrado':
      return 'Este celular não está cadastrado. Procure o gestor de frota para fazer o seu cadastro.';
    case 'inativo':
      return 'Cadastro inativo. Procure o gestor de frota.';
    case 'sem_acesso':
      return 'Seu acesso ainda não foi criado. Peça ao gestor da sua filial uma senha.';
    case 'bloqueado':
      return `Acesso bloqueado após 5 tentativas. Tente de novo ${
        r.ate ? `às ${horaLocal(r.ate)}` : 'em 1 hora'
      } ou peça ao gestor da sua filial uma senha nova.`;
  }
}

/** Destino depois de identificar: /login com o código de acesso. */
export function destinoComHint(hint: string): string {
  return `/login?hint=${encodeURIComponent(hint)}`;
}

/**
 * Opções do `signIn` do Logto: com um código de acesso válido (`p_<id>`), abre direto a tela
 * de senha com o identificador preenchido. Com `aceitarTeste` (modo demonstração, #71), vale
 * também a conta de teste `demo_<papel>`. Qualquer outro valor é ignorado.
 */
export function opcoesSignIn(
  hint: string | null | undefined,
  baseUrl: string,
  aceitarTeste = false,
) {
  if (!ehUsernameDePessoa(hint) && !(aceitarTeste && ehUsuarioTeste(hint))) return undefined;
  return {
    redirectUri: `${baseUrl}/callback`,
    loginHint: hint!,
    firstScreen: 'identifier:sign_in' as const,
    identifiers: ['username' as const],
  };
}

/** Validação local da troca de senha (as regras finais são da API e do Logto). */
export function erroTrocaSenha(nova: string, repetida: string): string | null {
  if (nova.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (nova !== repetida) return 'As duas senhas não são iguais.';
  return null;
}

export function primeiroNome(nome: string | null | undefined): string {
  return nome?.trim().split(/\s+/)[0] || 'tudo bem';
}

/**
 * /entrar só faz sentido com Logto de verdade e sem sessão: logado vai à raiz; sessão simulada
 * também (escolhe o papel lá); sem Logto configurado, /conta explica o que falta.
 */
export function destinoEntrar(estado: {
  simulada: boolean;
  logtoConfigurado: boolean;
  logado: boolean;
}): string | null {
  if (estado.simulada || estado.logado) return '/';
  if (!estado.logtoConfigurado) return '/conta';
  return null;
}

/**
 * Raiz do web: com senha temporária vai para /trocar-senha antes de qualquer tela. Sem sessão,
 * sessão simulada ou API fora do ar, segue o caminho normal (a API continua barrando).
 */
export async function destinoInicial(
  sessao: { simulada: boolean } | null,
  obterMe: () => Promise<{ trocarSenha: boolean }>,
  inicio: () => string,
): Promise<string> {
  if (sessao && !sessao.simulada) {
    const me = await obterMe().catch(() => null);
    if (me?.trocarSenha) return TROCAR_SENHA_PATH;
  }
  return inicio();
}
