import { describe, expect, it, vi } from 'vitest';
import { VEICULO_ID, abastecimento, regra } from './__fixtures__/campo';
import {
  PAGINA_MAXIMA,
  buscarExtrato,
  combustivelDoAbastecimento,
  lerPagina,
  mensagemDoPrime,
  motivoDaRecusa,
  precoPorLitro,
  textoRegra,
} from './abastecimentos';
import type { AbastecimentoCampo } from './api';

describe('lerPagina', () => {
  it('lê o número e limita a faixa', () => {
    expect(lerPagina(undefined)).toBe(1);
    expect(lerPagina('3')).toBe(3);
    expect(lerPagina(['2', '5'])).toBe(2);
    expect(lerPagina('0')).toBe(1);
    expect(lerPagina('abc')).toBe(1);
    expect(lerPagina('9999')).toBe(PAGINA_MAXIMA);
  });
});

describe('buscarExtrato', () => {
  const lista = (n: number) => Array.from({ length: n }, (_, i) => abastecimento(i % 9));

  it('pede 20 × página do veículo e ordena do mais recente', async () => {
    const abastecimentos = vi.fn(async () => [
      abastecimento(1),
      abastecimento(3),
      abastecimento(2),
    ]);
    const r = await buscarExtrato({ abastecimentos }, VEICULO_ID, 2);
    expect(abastecimentos).toHaveBeenCalledWith({ veiculo_id: VEICULO_ID, limite: 40 });
    expect(r.itens.map((a) => a.posto)).toEqual([
      'Posto Teste 3',
      'Posto Teste 2',
      'Posto Teste 1',
    ]);
    expect(r).toMatchObject({ pagina: 2, temMais: false });
  });

  it('página cheia indica que pode haver mais', async () => {
    const r = await buscarExtrato({ abastecimentos: async () => lista(20) }, VEICULO_ID);
    expect(r.temMais).toBe(true);
  });

  it('na última página permitida não oferece mais', async () => {
    const r = await buscarExtrato(
      { abastecimentos: async () => lista(20 * PAGINA_MAXIMA) },
      VEICULO_ID,
      PAGINA_MAXIMA,
    );
    expect(r.temMais).toBe(false);
  });
});

describe('combustivelDoAbastecimento', () => {
  it('produto do Prime; senão, o combustível do cadastro', () => {
    expect(combustivelDoAbastecimento(abastecimento(1))).toBe('ETANOL COMUM');
    expect(combustivelDoAbastecimento(abastecimento(1, { produto_prime: null }))).toBe('Etanol');
    expect(
      combustivelDoAbastecimento(abastecimento(1, { produto_prime: ' ', combustivel: 'flex' })),
    ).toBe('Flex');
  });
});

describe('motivoDaRecusa', () => {
  const recusado = (extra: Record<string, unknown>) =>
    abastecimento(1, { status: 'recusado', ...extra });

  it('aprovado não tem motivo', () => {
    expect(motivoDaRecusa(abastecimento(1))).toBeNull();
  });

  it('usa o rótulo do código de bloqueio', () => {
    expect(
      motivoDaRecusa(recusado({ codigo_bloqueio: 'capacidade_tanque', motivo_recusa: 'x' })),
    ).toBe('Capacidade do tanque excedida');
  });

  it('código "outro" ou desconhecido cai no motivo_recusa', () => {
    expect(
      motivoDaRecusa(recusado({ codigo_bloqueio: 'outro', motivo_recusa: 'Cartão bloqueado' })),
    ).toBe('Cartão bloqueado');
  });

  it('sem código nem motivo, classifica a mensagem do Prime', () => {
    expect(motivoDaRecusa(recusado({ mensagem_prime: 'Media/Km Veiculo em Restr' }))).toBe(
      'Média de km/l fora da faixa do veículo',
    );
  });

  it('recusado sem nenhuma informação → null', () => {
    expect(motivoDaRecusa(recusado({}))).toBeNull();
  });
});

describe('mensagemDoPrime', () => {
  it('prefixa com "Prime:" e some quando vazia', () => {
    expect(mensagemDoPrime({ mensagemPrime: 'Capacidade do Tanque Exc' })).toBe(
      'Prime: Capacidade do Tanque Exc',
    );
    expect(mensagemDoPrime({ mensagemPrime: null })).toBeNull();
    expect(mensagemDoPrime({ mensagemPrime: '  ' })).toBeNull();
  });
});

describe('precoPorLitro', () => {
  const base = { valor: 200, litros: 40 } as Pick<AbastecimentoCampo, 'valor' | 'litros'>;
  it('usa o informado ou calcula valor ÷ litros', () => {
    expect(precoPorLitro({ ...base, precoLitro: 5.9 })).toBe(5.9);
    expect(precoPorLitro({ ...base, precoLitro: null })).toBe(5);
    expect(precoPorLitro({ valor: 0, litros: 0, precoLitro: null })).toBeNull();
  });
});

describe('textoRegra', () => {
  it('janela, intervalo, máximo e tanque', () => {
    expect(textoRegra(regra, { modelo: 'Picape Teste', capacidadeTanqueL: 55 })).toBe(
      '06:00 às 22:00, intervalo de 120 min, máximo de 2 por dia. Tanque do Picape Teste: 55 L. Se o sistema recusar o abastecimento, a gestão é avisada.',
    );
  });

  it('sem capacidade omite a frase do tanque', () => {
    expect(textoRegra(regra, { modelo: 'Picape Teste', capacidadeTanqueL: null })).toBe(
      '06:00 às 22:00, intervalo de 120 min, máximo de 2 por dia. Se o sistema recusar o abastecimento, a gestão é avisada.',
    );
  });
});
