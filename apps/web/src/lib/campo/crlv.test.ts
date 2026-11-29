import { describe, expect, it } from 'vitest';
import { AGORA, apiFalsa, documento, veiculo } from './__fixtures__/campo';
import { carregarCrlv, montarCrlv, pilulaCrlv } from './crlv';

describe('CRLV', () => {
  it('pílula pela regra de vencimentos (30 dias)', () => {
    expect(pilulaCrlv('2026-10-31', AGORA).rotulo).toBe('Em dia');
    expect(pilulaCrlv('2025-12-20', AGORA)).toEqual({ rotulo: 'Vence em breve', tom: 'atencao' });
    expect(pilulaCrlv('2025-11-01', AGORA).rotulo).toBe('Vencido');
    expect(pilulaCrlv(null, AGORA).rotulo).toBe('Em dia');
  });

  it('liberado: dados do dialog', () => {
    const c = montarCrlv([documento()], veiculo, AGORA);
    expect(c).toEqual({
      liberado: true,
      dados: expect.objectContaining({
        placa: 'TST1A23',
        modelo: 'Picape Teste',
        combustivel: 'Flex (gasolina e etanol)',
        propriedade: 'Frota própria',
        exercicio: '2025',
        validade: '31/10/2026',
        url: null,
      }),
    });
    const locado = montarCrlv(
      [documento({ descricao: null, placa: null, url: '/arq' })],
      { ...veiculo, contrato: 'localiza', combustivel: null },
      AGORA,
    );
    expect(locado.liberado && locado.dados).toMatchObject({
      propriedade: 'Locadora',
      combustivel: 'não informado',
      exercicio: '2026',
      url: '/arq',
    });
  });

  it('não liberado: sem arquivo ou recusado', async () => {
    expect(montarCrlv([documento({ enviado: false })], veiculo, AGORA)).toEqual({
      liberado: false,
    });
    expect(montarCrlv([documento({ revisao: 'recusado' })], veiculo, AGORA)).toEqual({
      liberado: false,
    });
    const sem = montarCrlv([documento({ vencimento: null, descricao: 'CRLV' })], veiculo, AGORA);
    expect(sem.liberado && sem.dados).toMatchObject({
      exercicio: 'não informado',
      validade: 'não informada',
    });
    expect((await carregarCrlv(apiFalsa(), veiculo, AGORA)).liberado).toBe(true);
  });
});
