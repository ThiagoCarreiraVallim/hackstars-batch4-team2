// Textos para o condutor e token da pré-validação (funções puras). Dados sintéticos.
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { QUALIDADE_BOA } from './__fixtures__/cliente-visao-falso';
import type { DecisaoValidacao } from './decidir-validacao';
import {
  MOTIVO_USADA_REPROVADA,
  VALIDADE_TOKEN_MS,
  assinarToken,
  chaveDoToken,
  decisaoComToken,
  indefinida,
  textosParaCondutor,
  verificarToken,
} from './pre-validacao';

const AGORA = new Date('2026-11-29T12:00:00Z');
const SHA = 'a'.repeat(64);
const CHAVE = chaveDoToken('segredo-de-teste-com-mais-de-32-caracteres');
const LEITURA = {
  veiculoPresente: true,
  painelPresente: false,
  placaLida: 'ABC1D23',
  kmLido: null,
};

const token = (extra: Partial<Parameters<typeof assinarToken>[0]> = {}, agora = AGORA) =>
  assinarToken(
    {
      sha256: SHA,
      posicao: 'frente',
      situacao: 'aprovada',
      leitura: LEITURA,
      qualidade: QUALIDADE_BOA,
      rotulos: [{ nome: 'Car', confianca: 98 }],
      ...extra,
    },
    CHAVE,
    agora,
  );

describe('textosParaCondutor', () => {
  const recusada = (codigo: string, mensagem = 'x'): DecisaoValidacao => ({
    situacao: 'recusada',
    motivos: [{ codigo: codigo as never, mensagem }],
  });

  it('foto escura e foto tremida têm motivo e dica diferentes', () => {
    expect(
      textosParaCondutor(recusada('ilegivel'), 'frente', { ...QUALIDADE_BOA, brilho: 5 }),
    ).toEqual({
      situacao: 'reprovada',
      motivo: 'Foto escura.',
      dicas: ['Acenda a luz ou chegue mais perto.'],
    });
    expect(
      textosParaCondutor(recusada('ilegivel'), 'frente', { ...QUALIDADE_BOA, nitidez: 2 }).motivo,
    ).toBe('Foto tremida ou sem foco.');
  });

  it('sem veículo: a dica fala da posição; demais reprovações têm texto curto', () => {
    expect(textosParaCondutor(recusada('sem_veiculo'), 'traseira', QUALIDADE_BOA)).toEqual({
      situacao: 'reprovada',
      motivo: 'O veículo não apareceu na foto.',
      dicas: ['Enquadre a traseira inteira, com a placa.'],
    });
    expect(textosParaCondutor(recusada('sem_veiculo'), 'pneu', QUALIDADE_BOA).dicas).toEqual([
      'Mostre o veículo inteiro dentro da moldura.',
    ]);
    for (const codigo of ['sem_painel', 'placa_diferente', 'foto_repetida']) {
      const t = textosParaCondutor(recusada(codigo), 'frente', QUALIDADE_BOA);
      expect(t.motivo).toBeTruthy();
      expect(t.dicas).toHaveLength(1);
    }
  });

  it('aprovada e alerta saem como aprovada; o alerta vira dica', () => {
    expect(
      textosParaCondutor({ situacao: 'aprovada', motivos: [] }, 'frente', QUALIDADE_BOA),
    ).toEqual({ situacao: 'aprovada', motivo: null, dicas: [] });
    const alerta = textosParaCondutor(
      {
        situacao: 'alerta',
        motivos: [
          { codigo: 'placa_nao_lida', mensagem: 'x' },
          { codigo: 'pouca_luz', mensagem: 'x' },
          { codigo: 'km_nao_lido', mensagem: 'x' },
          { codigo: 'km_menor', mensagem: 'Km lido menor.' },
        ],
      },
      'traseira',
      QUALIDADE_BOA,
    );
    expect(alerta.situacao).toBe('aprovada');
    expect(alerta.dicas).toEqual([
      'A placa não apareceu. Enquadre a traseira inteira, com a placa.',
      'Se der, procure um lugar mais claro.',
      'Confira se o km aparece no painel.',
    ]);
  });

  it('indefinida não leva token', () => {
    expect(indefinida('Validação automática desligada')).toEqual({
      situacao: 'indefinida',
      motivo: 'Validação automática desligada',
      dicas: [],
      validacaoToken: null,
    });
  });
});

describe('token da pré-validação', () => {
  it('volta o conteúdo com o mesmo sha256 e posição dentro dos 30 min', () => {
    const t = token();
    const c = verificarToken(t, CHAVE, { sha256: SHA.toUpperCase(), posicao: 'frente' }, AGORA);
    expect(c).toMatchObject({ v: 1, sha256: SHA, posicao: 'frente', leitura: LEITURA });
    expect(c!.exp).toBe(AGORA.getTime() + VALIDADE_TOKEN_MS);
  });

  it('recusa outro arquivo, outra posição, vencido, adulterado ou de outra chave', () => {
    const t = token();
    const esperado = { sha256: SHA, posicao: 'frente' };
    expect(verificarToken(t, CHAVE, { ...esperado, sha256: 'b'.repeat(64) }, AGORA)).toBeNull();
    expect(verificarToken(t, CHAVE, { ...esperado, posicao: 'traseira' }, AGORA)).toBeNull();
    const depois = new Date(AGORA.getTime() + VALIDADE_TOKEN_MS + 1);
    expect(verificarToken(t, CHAVE, esperado, depois)).toBeNull();
    expect(
      verificarToken(t, chaveDoToken('outra-chave-com-mais-de-32-caracteres!!'), esperado, AGORA),
    ).toBeNull();
    const [dados, assinatura] = t.split('.');
    const outro = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(dados!, 'base64url').toString()), situacao: 'x' }),
    ).toString('base64url');
    expect(verificarToken(`${outro}.${assinatura}`, CHAVE, esperado, AGORA)).toBeNull();
    expect(verificarToken('lixo', CHAVE, esperado, AGORA)).toBeNull();
    expect(verificarToken(`${t}.extra`, CHAVE, esperado, AGORA)).toBeNull();
  });

  it('assinatura certa com conteúdo fora do formato é recusada', () => {
    const dados = Buffer.from('não é json').toString('base64url');
    const sig = createHmac('sha256', CHAVE).update(dados).digest('base64url');
    expect(
      verificarToken(`${dados}.${sig}`, CHAVE, { sha256: SHA, posicao: 'frente' }, AGORA),
    ).toBeNull();
  });
});

describe('decisaoComToken', () => {
  const recusada: DecisaoValidacao = {
    situacao: 'recusada',
    motivos: [{ codigo: 'sem_veiculo', mensagem: 'Sem veículo.' }],
  };

  it('reprovada na hora e usada assim mesmo: alerta para a gestão', () => {
    expect(decisaoComToken({ situacao: 'recusada' }, recusada)).toEqual({
      situacao: 'alerta',
      motivos: [MOTIVO_USADA_REPROVADA, ...recusada.motivos],
    });
  });

  it('aprovada na hora e reprovada no envio (contexto novo): continua reprovada', () => {
    expect(decisaoComToken({ situacao: 'aprovada' }, recusada)).toBe(recusada);
    const ok: DecisaoValidacao = { situacao: 'aprovada', motivos: [] };
    expect(decisaoComToken({ situacao: 'recusada' }, ok)).toBe(ok);
  });
});
