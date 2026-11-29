import { describe, expect, it, vi } from 'vitest';
import { abastecimento, AGORA, apiFalsa, revisao, VEICULO_ID } from './__fixtures__/campo';
import {
  badgeRevisao,
  carregarManutencao,
  mediaKmDia,
  proximaRevisao,
  textoManutencao,
} from './manutencao';

describe('previsão de manutenção', () => {
  it('próxima revisão: não realizada, menor km e depois a data', () => {
    const a = revisao({ id: 'a', km_previsto: 100_000 });
    const b = revisao({ id: 'b', km_previsto: 90_000 });
    const feita = revisao({ id: 'c', km_previsto: 85_000, realizada: true });
    const data = revisao({ id: 'd', km_previsto: null, data_prevista: '2026-01-10' });
    expect(proximaRevisao([a, b, feita, data])!.id).toBe('b');
    expect(proximaRevisao([data])!.id).toBe('d');
    expect(proximaRevisao([revisao({ km_previsto: null })])).toBeNull();
  });

  it('média km/dia do 1º abastecimento dos últimos 30 dias', () => {
    // abastecimento(1): 21/11 13:00 UTC, km 84.100; agora 26/11 14:00 UTC (~5,04 dias)
    expect(mediaKmDia(84_600, [abastecimento(1), abastecimento(3)], AGORA)).toBeCloseTo(99.2, 0);
    expect(mediaKmDia(84_600, [], AGORA)).toBeNull();
    expect(mediaKmDia(84_000, [abastecimento(1)], AGORA)).toBeNull();
  });

  it('textos', () => {
    expect(textoManutencao(null, 1, null)).toBe('Nenhuma revisão programada.');
    expect(textoManutencao(revisao(), 84_290, 100)).toBe(
      'Próxima revisão aos 90.000 km. Faltam 5.710 km, cerca de 57 dias.',
    );
    expect(textoManutencao(revisao(), 84_290, null)).toBe(
      'Próxima revisão aos 90.000 km. Faltam 5.710 km.',
    );
    expect(textoManutencao(revisao(), 90_100, null)).toContain('Já passou 100 km');
    expect(
      textoManutencao(revisao({ km_previsto: null, data_prevista: '2026-01-10' }), 1, null),
    ).toBe('Prevista para 10/01/2026.');
  });

  it('carrega revisões e abastecimentos dos últimos 30 dias', async () => {
    const abastecimentos = vi.fn(async () => [abastecimento(1)]);
    const m = await carregarManutencao(apiFalsa({ abastecimentos }), {
      veiculoId: VEICULO_ID,
      kmAtual: 84_290,
      agora: AGORA,
    });
    expect(abastecimentos).toHaveBeenCalledWith({ veiculo_id: VEICULO_ID, desde: '2025-10-27' });
    expect(m.descricao).toBe('Revisão 90 mil');
    expect(m.texto).toMatch(
      /^Próxima revisão aos 90\.000 km\. Faltam 5\.710 km, cerca de \d+ dias\.$/,
    );
  });

  it('badge da revisão do checklist', () => {
    expect(badgeRevisao('aprovado').rotulo).toBe('Feito');
    expect(badgeRevisao('pendente').rotulo).toBe('Em revisão');
    expect(badgeRevisao('recusado').tom).toBe('critico');
    expect(badgeRevisao('outro').rotulo).toBe('Em revisão');
  });
});
