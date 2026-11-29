import { validarCnpj } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { gerarSeed } from './seed';
import { CODIGO_PRIME_SEED, POSTOS_SEED, siglaCidade } from './seed-prime';

describe('seed no formato do Prime', () => {
  const dados = gerarSeed();

  it('sigla da unidade a partir da cidade', () => {
    expect(siglaCidade('Lucas do Rio Verde')).toBe('LRV');
    expect(siglaCidade('Sinop')).toBe('SIN');
    expect(siglaCidade('Matupá')).toBe('MAT');
    expect(new Set(dados.filiais.map((f) => f.unidadePrime)).size).toBe(dados.filiais.length);
  });

  it('veículos com código do Prime, subunidade "SIG01 - DEPTO" e vínculo', () => {
    const codigos = dados.veiculos.map((v) => v.codigoPrime);
    expect(new Set(codigos).size).toBe(dados.veiculos.length);
    // faixa reservada: nunca colide com o código de um veículo ou condutor real do Prime
    expect(codigos.every((c) => c! > CODIGO_PRIME_SEED.veiculos)).toBe(true);
    expect(dados.condutores.every((c) => c.codigoPrime! >= CODIGO_PRIME_SEED.condutores)).toBe(
      true,
    );
    const subs = new Map(dados.subunidades.map((s) => [s.id, s]));
    for (const v of dados.veiculos) {
      const s = subs.get(v.centroCustoId!);
      expect(s?.nome).toMatch(/^[A-Z]{2,3}01 - (SERVICOS|COMERCIAL|PECAS|CORPORATIVO)$/);
      expect(s?.filialId).toBe(v.filialId);
      expect(v.origemDado).toBe('simulado');
    }
    expect(dados.veiculos.some((v) => v.vinculoPrime === 'locado')).toBe(true);
    expect(dados.veiculos.some((v) => v.vinculoPrime === 'proprio')).toBe(true);
  });

  it('postos com CNPJ válido, preços e abastecimentos ligados ao posto', () => {
    expect(dados.postos).toHaveLength(POSTOS_SEED.length);
    expect(dados.postos.every((p) => validarCnpj(p.cnpj) && p.simulado)).toBe(true);
    expect(dados.precosPostos).toHaveLength(POSTOS_SEED.length * 3);
    expect(dados.abastecimentos.every((a) => a.postoId && a.precoLitro && a.produtoPrime)).toBe(
      true,
    );
  });

  it('um bloqueio de cada tipo do Prime, com o texto cortado', () => {
    const recusados = dados.abastecimentos.filter((a) => a.status === 'recusado');
    expect(new Set(recusados.map((a) => a.codigoBloqueio))).toEqual(
      new Set([
        'media_km',
        'condutor_nao_autorizado',
        'combustivel_nao_autorizado',
        'venda_cancelada',
        'capacidade_tanque',
      ]),
    );
    expect(recusados.find((a) => a.mensagemPrime === 'Venda Cancelada')?.tipoVendaPrime).toBe(
      'CANCELADO',
    );
    const ids = dados.abastecimentos.map((a) => a.transacaoPrimeId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
