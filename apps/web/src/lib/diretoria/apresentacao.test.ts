import { describe, expect, it } from 'vitest';
import {
  acima,
  deltaGasto,
  emRelacaoAMeta,
  faixaDaNotaTela,
  notaTexto,
  reaisCompacto,
} from './apresentacao';

describe('textos da diretoria', () => {
  it('reais compactos e relação com a meta', () => {
    expect(reaisCompacto(12_300)).toBe('R$ 12,3 mil');
    expect(reaisCompacto(-1_250_000)).toBe('R$ 1,3 mi');
    expect(reaisCompacto(850)).toBe('R$ 850');
    expect(emRelacaoAMeta(-12_300)).toEqual({
      texto: 'R$ 12,3 mil abaixo da meta',
      tom: 'sucesso',
    });
    expect(emRelacaoAMeta(8_400)).toEqual({ texto: 'R$ 8,4 mil acima da meta', tom: 'critico' });
    expect(emRelacaoAMeta(0.2).texto).toBe('na meta');
    expect(acima(8_400)).toBe('R$ 8,4 mil acima');
  });

  it('faixas da nota 85/65 e delta do gasto (subir é ruim)', () => {
    expect(faixaDaNotaTela(85)).toBe('ok');
    expect(faixaDaNotaTela(65)).toBe('atencao');
    expect(faixaDaNotaTela(64.9)).toBe('critico');
    expect(faixaDaNotaTela(null)).toBe('neutro');
    expect(deltaGasto(12.5)).toMatchObject({ valor: '+12,5%', direcao: 'sobe', tom: 'critico' });
    expect(deltaGasto(-3)).toMatchObject({ direcao: 'desce', tom: 'ok' });
    expect(deltaGasto(0)).toMatchObject({ direcao: 'estavel', tom: 'neutro' });
    expect(deltaGasto(null)).toBeUndefined();
    expect(notaTexto(84.5)).toBe('84,5');
    expect(notaTexto(null)).toBe('—');
  });
});
