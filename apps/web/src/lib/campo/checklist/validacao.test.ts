import { describe, expect, it } from 'vitest';
import { VALIDACAO_53 } from './__fixtures__/validacao';
import {
  LIMITE_VALIDACAO_MS,
  completarPosicoes,
  continuarPolling,
  kmDivergente,
  validacaoPendente,
  validacaoSchema,
} from './validacao';

describe('validacaoSchema (adaptador da #53)', () => {
  it('formato da #53: ok/reprovada, motivos[] e km_lido por foto', () => {
    const v = validacaoSchema.parse(VALIDACAO_53);
    expect(v.situacao).toBe('recusada');
    expect(v.kmLido).toBe(18_420);
    expect(v.fotos.map((f) => [f.posicao, f.situacao])).toEqual([
      ['frente', 'aprovada'],
      ['traseira', 'recusada'],
      ['painel_hodometro', 'aprovada'],
      ['lateral_direita', 'pendente'],
    ]);
    expect(v.fotos[1]!.motivo).toBe('A foto não mostra a traseira do veículo.');
  });

  it('formato da #54: aprovada/recusada, motivo e km_lido no topo; alerta e desconhecido', () => {
    const v = validacaoSchema.parse({
      checklist_id: 'c1',
      situacao: 'pendente',
      km_lido: 12_345,
      fotos: [
        { foto_id: 'f1', posicao: 'frente', situacao: 'recusada', motivo: 'Foto tremida.' },
        { posicao: 'traseira', situacao: 'alerta' },
        { posicao: 'painel', situacao: 'novo_status' },
      ],
    });
    expect(v.kmLido).toBe(12_345);
    expect(v.fotos.map((f) => f.situacao)).toEqual(['recusada', 'alerta', 'pendente']);
    expect(v.fotos[0]!.motivo).toBe('Foto tremida.');
  });
  it('foto refeita: vale a mais recente da posição', () => {
    const v = validacaoSchema.parse({
      ...VALIDACAO_53,
      fotos: [
        ...VALIDACAO_53.fotos,
        { ...VALIDACAO_53.fotos[1]!, foto_id: 'nova', situacao: 'pendente', motivos: [] },
      ],
    });
    const traseiras = v.fotos.filter((f) => f.posicao === 'traseira');
    expect(traseiras).toEqual([
      { fotoId: 'nova', posicao: 'traseira', situacao: 'pendente', motivo: null },
    ]);
  });
});

describe('pendente, polling e km', () => {
  it('404 vira tudo pendente; completa posições que faltam', () => {
    const p = validacaoPendente('c1', ['frente', 'traseira']);
    expect(p.fotos.every((f) => f.situacao === 'pendente')).toBe(true);
    const v = completarPosicoes(validacaoSchema.parse(VALIDACAO_53), [
      'frente',
      'lateral_esquerda',
    ]);
    expect(v.fotos.map((f) => f.posicao)).toContain('lateral_esquerda');
  });

  it('para o polling sem pendentes ou depois de 90 s', () => {
    const p = validacaoPendente('c1', ['frente']);
    expect(continuarPolling(p, 0, 3000)).toBe(true);
    expect(continuarPolling(p, 0, LIMITE_VALIDACAO_MS)).toBe(false);
    const ok = { ...p, fotos: [{ ...p.fotos[0]!, situacao: 'aprovada' as const }] };
    expect(continuarPolling(ok, 0, 3000)).toBe(false);
  });

  it('km divergente só acima de 50 km', () => {
    expect(kmDivergente(null, 100)).toBeNull();
    expect(kmDivergente(150, 100)).toBeNull();
    expect(kmDivergente(151, 100)).toBe(151);
    expect(kmDivergente(40, 100)).toBe(40);
  });
});
