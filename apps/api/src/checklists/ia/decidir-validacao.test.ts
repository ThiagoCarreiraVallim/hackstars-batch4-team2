import { describe, expect, it } from 'vitest';
import { decidirValidacao, type EntradaDecisao } from './decidir-validacao';

const base = (e: Partial<EntradaDecisao> = {}): EntradaDecisao => ({
  leitura: { veiculoPresente: true, painelPresente: true, placaLida: 'ABC1D23', kmLido: null },
  qualidade: { brilho: 70, nitidez: 60, contraste: 50 },
  posicao: 'frente',
  placaVeiculo: 'abc-1d23',
  kmInformado: 10_000,
  kmAnterior: 9_500,
  repetida: false,
  ...e,
});
const leitura = (l: Partial<EntradaDecisao['leitura']>) => ({ ...base().leitura, ...l });
const painel = (kmLido: number | null, e: Partial<EntradaDecisao> = {}) =>
  base({ posicao: 'painel_hodometro', leitura: leitura({ placaLida: null, kmLido }), ...e });

describe('decidirValidacao', () => {
  it.each<[string, EntradaDecisao, string]>([
    [
      'sem veículo',
      base({ posicao: 'traseira', leitura: leitura({ veiculoPresente: false }) }),
      'sem_veiculo',
    ],
    [
      'sem painel',
      painel(null, { leitura: leitura({ painelPresente: false, placaLida: null, kmLido: null }) }),
      'sem_painel',
    ],
    [
      'ilegível (nitidez)',
      base({ qualidade: { brilho: 70, nitidez: 9, contraste: 50 } }),
      'ilegivel',
    ],
    [
      'ilegível (escura)',
      base({ qualidade: { brilho: 14, nitidez: 60, contraste: 50 } }),
      'ilegivel',
    ],
    ['placa diferente', base({ leitura: leitura({ placaLida: 'XYZ9K87' }) }), 'placa_diferente'],
    ['foto repetida', base({ repetida: true }), 'foto_repetida'],
  ])('reprova: %s', (_nome, entrada, codigo) => {
    const d = decidirValidacao(entrada);
    expect(d.situacao).toBe('recusada');
    expect(d.motivos.map((m) => m.codigo)).toContain(codigo);
  });

  it.each<[string, EntradaDecisao, string]>([
    ['pouca luz', base({ qualidade: { brilho: 20, nitidez: 60, contraste: 50 } }), 'pouca_luz'],
    [
      'placa não lida',
      base({ posicao: 'traseira', leitura: leitura({ placaLida: null }) }),
      'placa_nao_lida',
    ],
    ['km não lido', painel(null), 'km_nao_lido'],
    ['km menor', painel(9_400, { kmInformado: 9_400 }), 'km_menor'],
    ['km divergente', painel(11_200), 'km_divergente'],
    ['salto de km', painel(15_000, { kmInformado: 15_000 }), 'salto_km'],
  ])('alerta: %s', (_nome, entrada, codigo) => {
    const d = decidirValidacao(entrada);
    expect(d.situacao).toBe('alerta');
    expect(d.motivos.map((m) => m.codigo)).toEqual([codigo]);
  });

  it('tudo certo: aprovada, sem motivo', () => {
    expect(decidirValidacao(base())).toEqual({ situacao: 'aprovada', motivos: [] });
    expect(decidirValidacao(painel(10_050))).toEqual({ situacao: 'aprovada', motivos: [] });
    // lateral sem placa lida não é alerta; sem km anterior não compara
    expect(
      decidirValidacao(base({ posicao: 'lateral_esquerda', leitura: leitura({ placaLida: null }) }))
        .situacao,
    ).toBe('aprovada');
    expect(decidirValidacao(painel(10_050, { kmAnterior: null })).situacao).toBe('aprovada');
  });

  it('mensagens para o condutor', () => {
    const semVeiculo = decidirValidacao(
      base({ posicao: 'lateral_direita', leitura: leitura({ veiculoPresente: false }) }),
    );
    expect(semVeiculo.motivos[0]!.mensagem).toBe(
      'A foto não mostra o veículo. Tire de novo mostrando a lateral direita.',
    );
    const menor = decidirValidacao(painel(9_400, { kmInformado: 9_400 }));
    expect(menor.motivos[0]!.mensagem).toBe(
      'Km lido 9.400 é menor que o último registrado (9.500). O km não pode diminuir.',
    );
  });

  it('reprovada leva só os motivos de reprovação (ilegível primeiro)', () => {
    const d = decidirValidacao(
      base({
        qualidade: { brilho: 10, nitidez: 5, contraste: 10 },
        leitura: leitura({ veiculoPresente: false, placaLida: null }),
      }),
    );
    expect(d.motivos.map((m) => m.codigo)).toEqual(['ilegivel', 'sem_veiculo']);
  });

  it('posição fora da lista: só nitidez e brilho', () => {
    const extra = base({
      posicao: 'pneus',
      leitura: {
        veiculoPresente: false,
        painelPresente: false,
        placaLida: 'XYZ9K87',
        kmLido: null,
      },
    });
    expect(decidirValidacao(extra).situacao).toBe('aprovada');
    expect(
      decidirValidacao({ ...extra, qualidade: { brilho: 70, nitidez: 2, contraste: 50 } }).situacao,
    ).toBe('recusada');
  });
});
