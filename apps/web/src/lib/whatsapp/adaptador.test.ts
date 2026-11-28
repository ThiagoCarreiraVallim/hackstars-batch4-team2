import { describe, expect, it } from 'vitest';
import { ConfigWhatsappError, escolherAdaptador } from './adaptador';
import { AdaptadorEvolution } from './evolution';
import { AdaptadorMock } from './mock';

describe('escolherAdaptador', () => {
  it('mock é o padrão', () => {
    expect(escolherAdaptador({})).toBeInstanceOf(AdaptadorMock);
  });

  it('evolution exige URL, chave e instância', () => {
    expect(() => escolherAdaptador({ EVOLUTION_MODO: 'evolution' })).toThrow(ConfigWhatsappError);
    try {
      escolherAdaptador({ EVOLUTION_MODO: 'evolution', EVOLUTION_API_URL: 'http://x' });
    } catch (e) {
      expect((e as ConfigWhatsappError).faltando).toEqual([
        'EVOLUTION_API_KEY',
        'EVOLUTION_INSTANCE',
      ]);
    }
    const a = escolherAdaptador({
      EVOLUTION_MODO: 'evolution',
      EVOLUTION_API_URL: 'http://x',
      EVOLUTION_API_KEY: 'k',
      EVOLUTION_INSTANCE: 'i',
    });
    expect(a).toBeInstanceOf(AdaptadorEvolution);
  });

  it('modo desconhecido é erro de configuração', () => {
    expect(() => escolherAdaptador({ EVOLUTION_MODO: 'zap' })).toThrow(/mock\|evolution/);
  });
});
