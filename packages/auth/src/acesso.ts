// Login do condutor por celular e senha (issue #56). Regras puras, usadas pela API e pelo web.
// A conta da pessoa no Logto tem um username opaco (`p_<id sem hífens>`): não revela o
// telefone e serve a qualquer número de `telefones_pessoa`.
// Sem `node:crypto`: o pacote também entra no bundle do navegador (menu do web). O sorteio usa
// a Web Crypto (Node 22 e navegadores), com rejeição para não enviesar.

/** Inteiro uniforme em [min, max), como `crypto.randomInt`. */
export function randomInt(min: number, max: number): number {
  const faixa = max - min;
  const limite = Math.floor(0x1_0000_0000 / faixa) * faixa;
  const buf = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(buf);
  while (buf[0]! >= limite);
  return min + (buf[0]! % faixa);
}

/** Username de pessoa no Logto: `p_` + 32 dígitos hexadecimais. */
export const REGEX_USERNAME_PESSOA = /^p_[0-9a-f]{32}$/;

export function usernameDaPessoa(condutorId: string): string {
  return `p_${condutorId.replace(/-/g, '').toLowerCase()}`;
}

export function ehUsernameDePessoa(username: string | null | undefined): boolean {
  return typeof username === 'string' && REGEX_USERNAME_PESSOA.test(username);
}

/** Volta o uuid do condutor a partir do username (`p_…`); null se não for de pessoa. */
export function condutorIdDoUsername(username: string | null | undefined): string | null {
  if (!ehUsernameDePessoa(username)) return null;
  const h = username!.slice(2);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Senha temporária de 6 dígitos (100000–999999), mostrada uma vez ao gestor. */
export function gerarSenhaTemporaria(
  aleatorio: (min: number, max: number) => number = randomInt,
): string {
  return String(aleatorio(100_000, 1_000_000));
}

export const SENHA_MIN = 8;
export const SENHA_MAX = 64;

/** Motivo para recusar a senha nova (pt-BR) ou null se ela passa nas regras locais. */
export function motivoSenhaRecusada(
  nova: string,
  contexto: { telefones: string[] },
): string | null {
  if (nova.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`;
  if (nova.length > SENHA_MAX) return `A senha pode ter no máximo ${SENHA_MAX} caracteres.`;
  if (/^\d+$/.test(nova)) {
    const finais = contexto.telefones
      .map((t) => t.replace(/\D/g, '').slice(-4))
      .filter((f) => f.length === 4);
    if (finais.some((f) => nova.includes(f))) return 'Não use números do seu celular na senha.';
  }
  return null;
}

/** DDD e número de um telefone brasileiro (E.164 ou só dígitos); null se não der. */
function partesTelefone(numero: string): { ddd: string; resto: string } | null {
  let d = numero.replace(/\D/g, '');
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return { ddd: d.slice(0, 2), resto: d.slice(2) };
}

/** LGPD: `(65) •••••-0001`. Fora do formato brasileiro, só os 4 últimos dígitos. */
export function mascararCelular(numero: string): string {
  const p = partesTelefone(numero);
  if (!p) return `•••• ${numero.replace(/\D/g, '').slice(-4)}`;
  return `(${p.ddd}) ${'•'.repeat(p.resto.length - 4)}-${p.resto.slice(-4)}`;
}

/** `(65) 99999-0001`: só para quem tem `dados_pessoais:ler`. */
export function formatarCelular(numero: string): string {
  const p = partesTelefone(numero);
  if (!p) return numero;
  return `(${p.ddd}) ${p.resto.slice(0, -4)}-${p.resto.slice(-4)}`;
}
