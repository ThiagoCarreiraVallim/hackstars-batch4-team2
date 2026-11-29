import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import {
  AssinadorDelegado,
  TIPO_DELEGADO,
  VALIDADE_DELEGADO_S,
  chaveDelegado,
  ehTokenDelegado,
  type Delegacao,
} from './token-delegado';

const SEGREDO = 'token-de-servico-de-teste-com-32-chars';
const F1 = '7a000000-0000-4000-8000-000000000001';
const D1 = '7a000000-0000-4000-8000-0000000000d1';
const AGORA = new Date('2026-11-10T12:00:00Z');

const gestor: Delegacao = {
  usuarioId: '00000000-0000-4000-8000-000000000001',
  logtoId: 'sub-gestor',
  nome: 'Gestor Simulado',
  papel: 'gestor_filial',
  papeis: ['gestor_filial'],
  escopos: ['painel:ler', 'veiculos:ler'],
  filialId: F1,
  departamentoIds: [D1],
  condutorId: null,
};

describe('AssinadorDelegado', () => {
  const assinador = new AssinadorDelegado(SEGREDO);

  it('assina e devolve a sessão da pessoa, com papel, escopos e C4', async () => {
    const { token, expiraEm } = await assinador.assinar(gestor, AGORA);
    expect(expiraEm.getTime() - AGORA.getTime()).toBe(VALIDADE_DELEGADO_S * 1000);
    expect(ehTokenDelegado(token)).toBe(true);
    expect(await assinador.verificar(token, AGORA)).toEqual({
      tipo: 'pessoa',
      usuarioId: gestor.usuarioId,
      logtoId: 'sub-gestor',
      nome: 'Gestor Simulado',
      email: null,
      trocarSenha: false,
      papel: 'gestor_filial',
      papeis: ['gestor_filial'],
      escopos: ['painel:ler', 'veiculos:ler'],
      condutorId: null,
      filialId: F1,
      departamentoIds: [D1],
      delegado: true,
    });
  });

  it('expira em 15 minutos', async () => {
    const { token } = await assinador.assinar(gestor, AGORA);
    const depois = new Date(AGORA.getTime() + (VALIDADE_DELEGADO_S + 1) * 1000);
    await expect(assinador.verificar(token, depois)).rejects.toThrow();
  });

  it('recusa assinatura de outra chave e claims fora do contrato', async () => {
    const { token } = await new AssinadorDelegado(`${SEGREDO}-outro`).assinar(gestor, AGORA);
    await expect(assinador.verificar(token, AGORA)).rejects.toThrow();

    const semFilial = await new SignJWT({ papeis: [] })
      .setProtectedHeader({ alg: 'HS256', typ: TIPO_DELEGADO })
      .setIssuer('frota-api')
      .setAudience('frota-api')
      .setSubject(gestor.usuarioId)
      .setIssuedAt(Math.floor(AGORA.getTime() / 1000))
      .setExpirationTime(Math.floor(AGORA.getTime() / 1000) + 60)
      .sign(chaveDelegado(SEGREDO));
    await expect(assinador.verificar(semFilial, AGORA)).rejects.toThrow();
  });

  it('ehTokenDelegado só olha o typ do cabeçalho', async () => {
    expect(ehTokenDelegado('jwt:sub:papel')).toBe(false);
    expect(ehTokenDelegado('')).toBe(false);
    const outro = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .sign(chaveDelegado(SEGREDO));
    expect(ehTokenDelegado(outro)).toBe(false);
  });

  it('a chave é derivada do segredo, não o segredo direto', () => {
    expect(Buffer.from(chaveDelegado(SEGREDO)).toString()).not.toBe(SEGREDO);
    expect(chaveDelegado(SEGREDO)).toEqual(chaveDelegado(SEGREDO));
  });
});
