import { describe, expect, it, vi } from 'vitest';
import {
  abastecimento,
  AGORA,
  apiFalsa,
  CONDUTOR_ID,
  VEICULO_ID,
  veiculo,
} from './__fixtures__/campo';
import {
  carregarCota,
  faixaCota,
  kmNoMes,
  limiteDaPessoa,
  periodoDoMes,
  saldoCartao,
  somar,
} from './cota';

describe('cota do mês', () => {
  it('período do mês em Cuiabá', () => {
    expect(periodoDoMes(AGORA)).toEqual({ desde: '2025-11-01', ate: '2025-11-26' });
    // 1º/12 02:00 UTC ainda é 30/11 em Cuiabá
    expect(periodoDoMes(new Date('2025-12-01T02:00:00Z'))).toEqual({
      desde: '2025-11-01',
      ate: '2025-11-30',
    });
  });

  it('soma, km do mês e faixas', () => {
    const lista = [abastecimento(1), abastecimento(3), abastecimento(2, { km: null })];
    expect(somar(lista)).toEqual({ litros: 120, reais: 708 });
    expect(kmNoMes(lista)).toBe(200);
    expect(kmNoMes([abastecimento(1)])).toBeNull();
    expect(faixaCota(84.9).rotulo).toBe('Dentro da cota');
    expect(faixaCota(85).rotulo).toBe('Quase no limite');
    expect(faixaCota(100).rotulo).toBe('Quase no limite');
    expect(faixaCota(100.1)).toEqual({ rotulo: 'Acima da cota', tom: 'critico' });
  });

  it('saldo do cartão do Prime', () => {
    expect(saldoCartao(veiculo.prime)).toMatchObject({
      usado: 600,
      contratado: 1000,
      percentual: 60,
    });
    expect(saldoCartao(null)).toBeNull();
    expect(saldoCartao({ ...veiculo.prime!, saldoRestante: null })).toBeNull();
    expect(saldoCartao({ ...veiculo.prime!, saldoContratado: 0 })).toBeNull();
  });

  it('limite da pessoa vem do cadastro de cota; sem cadastro, null', () => {
    expect(limiteDaPessoa(null)).toBeNull();
    expect(
      limiteDaPessoa({ cotaLitrosMes: null, consumidoLitros: 0, percentualUsado: null }),
    ).toBeNull();
    expect(limiteDaPessoa({ cotaLitrosMes: 150, consumidoLitros: 0, percentualUsado: 0 })).toBe(
      150,
    );
  });

  it('carrega veículo e pessoa com aprovados do mês', async () => {
    const abastecimentos = vi.fn(async () => [abastecimento(1), abastecimento(2)]);
    const api = apiFalsa({
      abastecimentos,
      cotaPessoa: async () => ({ cotaLitrosMes: 90, consumidoLitros: 80, percentualUsado: 89 }),
    });
    const c = await carregarCota(api, {
      veiculoId: VEICULO_ID,
      condutorId: CONDUTOR_ID,
      agora: AGORA,
    });
    expect(abastecimentos).toHaveBeenCalledWith({
      veiculo_id: VEICULO_ID,
      status: 'aprovado',
      desde: '2025-11-01',
      ate: '2025-11-26',
    });
    expect(abastecimentos).toHaveBeenCalledWith(
      expect.objectContaining({ condutor_id: CONDUTOR_ID, status: 'aprovado' }),
    );
    expect(c.veiculo.gasto.litros).toBe(80);
    expect(c.veiculo.saldo?.faixa.rotulo).toBe('Dentro da cota');
    expect(c.pessoa).toMatchObject({ limiteLitros: 90, faixa: { rotulo: 'Quase no limite' } });
    expect(c.kmNoMes).toBe(100);
    expect(c.simulado).toBe(true);
  });

  it('cota da pessoa indisponível não derruba o card', async () => {
    const api = apiFalsa({
      cotaPessoa: async () => {
        throw new Error('x');
      },
    });
    const c = await carregarCota(api, {
      veiculoId: VEICULO_ID,
      condutorId: CONDUTOR_ID,
      agora: AGORA,
    });
    expect(c.pessoa.limiteLitros).toBeNull();
    expect(c.pessoa.faixa).toBeNull();
  });
});
