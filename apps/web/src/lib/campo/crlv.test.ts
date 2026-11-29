import { describe, expect, it } from 'vitest';
import { AGORA, VEICULO_ID, apiFalsa, crlvMeta, veiculo } from './__fixtures__/campo';
import { carregarCrlv, montarCrlv, pilulaCrlv, urlBaixarCrlv } from './crlv';

describe('CRLV', () => {
  it('pílula pela regra de vencimentos (30 dias)', () => {
    expect(pilulaCrlv('2026-10-31', AGORA).rotulo).toBe('Em dia');
    expect(pilulaCrlv('2025-12-20', AGORA)).toEqual({ rotulo: 'Vence em breve', tom: 'atencao' });
    expect(pilulaCrlv('2025-11-01', AGORA).rotulo).toBe('Vencido');
    expect(pilulaCrlv(null, AGORA).rotulo).toBe('Em dia');
  });

  it('liberado: dados do dialog e Baixar pela rota única', () => {
    const c = montarCrlv(crlvMeta(), veiculo, AGORA);
    expect(c).toEqual({
      liberado: true,
      dados: expect.objectContaining({
        placa: 'TST1A23',
        modelo: 'Picape Teste',
        combustivel: 'Flex (gasolina e etanol)',
        propriedade: 'Frota própria',
        exercicio: '2025',
        validade: '31/10/2026',
        url: `/veiculos/${VEICULO_ID}/crlv`,
      }),
    });
    const locado = montarCrlv(
      crlvMeta({ exercicio: null }),
      { ...veiculo, contrato: 'localiza', combustivel: null },
      AGORA,
    );
    expect(locado.liberado && locado.dados).toMatchObject({
      propriedade: 'Locadora',
      combustivel: 'não informado',
      exercicio: '2026',
    });
    expect(urlBaixarCrlv('a b')).toBe('/veiculos/a%20b/crlv');
  });

  it('não liberado: 404 da API, liberação desligada ou sem arquivo', async () => {
    expect(montarCrlv(null, veiculo, AGORA)).toEqual({ liberado: false });
    expect(montarCrlv(crlvMeta({ liberado: false }), veiculo, AGORA)).toEqual({
      liberado: false,
    });
    expect(montarCrlv(crlvMeta({ sha256: null }), veiculo, AGORA)).toEqual({ liberado: false });
    const sem = montarCrlv(crlvMeta({ vencimento: null, exercicio: 'CRLV' }), veiculo, AGORA);
    expect(sem.liberado && sem.dados).toMatchObject({
      exercicio: 'não informado',
      validade: 'não informada',
    });
    expect((await carregarCrlv(apiFalsa(), veiculo, AGORA)).liberado).toBe(true);
    const nada = apiFalsa({ crlv: async () => null });
    expect((await carregarCrlv(nada, veiculo, AGORA)).liberado).toBe(false);
  });
});
