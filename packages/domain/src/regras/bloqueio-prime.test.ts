import { describe, expect, it } from 'vitest';
import { ROTULOS_BLOQUEIO_PRIME, classificarBloqueioPrime } from './bloqueio-prime';

describe('classificarBloqueioPrime', () => {
  it.each([
    ['Media/Km Veiculo em Restr', 'media_km'],
    ['Venda Cancelada', 'venda_cancelada'],
    ['Condutor nao autorizado p', 'condutor_nao_autorizado'],
    ['Combustivel nao autorizad', 'combustivel_nao_autorizado'],
    ['Combustível não autorizado para o veículo', 'combustivel_nao_autorizado'],
    ['Capacidade do tanque exce', 'capacidade_tanque'],
    ['  CAPACIDADE   DE TANQUE EXCEDIDA ', 'capacidade_tanque'],
  ])('"%s" vira %s', (texto, codigo) => {
    const r = classificarBloqueioPrime(texto);
    expect(r?.codigo).toBe(codigo);
    expect(r?.rotulo).toBe(ROTULOS_BLOQUEIO_PRIME[codigo as keyof typeof ROTULOS_BLOQUEIO_PRIME]);
  });

  it('texto desconhecido vira "outro" com o texto original (espaços limpos)', () => {
    expect(classificarBloqueioPrime(' Limite  diario atingido ')).toEqual({
      codigo: 'outro',
      rotulo: 'Limite diario atingido',
    });
  });

  it('vazio, traço ou null = sem bloqueio', () => {
    expect(classificarBloqueioPrime(null)).toBeNull();
    expect(classificarBloqueioPrime(undefined)).toBeNull();
    expect(classificarBloqueioPrime('   ')).toBeNull();
    expect(classificarBloqueioPrime(' - ')).toBeNull();
  });
});
