import { describe, expect, it } from 'vitest';
import { diaCodigoOs } from './codigo-os';
import {
  CATEGORIAS_CHAMADO_C5,
  atrasado,
  categoriaPorNome,
  etapaDoChamado,
  normalizarTexto,
  podeMover,
  prazoDoChamado,
  protocoloDoChamado,
  situacaoPrazo,
  statusDaEtapa,
} from './chamado';

describe('etapas do chamado', () => {
  it('mapeia o status do banco para a etapa do C5', () => {
    expect(etapaDoChamado('aberto')).toBe('novo');
    expect(etapaDoChamado('em_andamento')).toBe('em_tratamento');
    expect(etapaDoChamado('aguardando')).toBe('em_tratamento');
    expect(etapaDoChamado('resolvido')).toBe('resolvido');
    expect(etapaDoChamado('cancelado')).toBe('cancelado');
  });

  it('mapeia a etapa do kanban para o status do banco', () => {
    expect(statusDaEtapa('novo')).toBe('aberto');
    expect(statusDaEtapa('em_tratamento')).toBe('em_andamento');
    expect(statusDaEtapa('resolvido')).toBe('resolvido');
  });

  it('só aceita tratar, resolver e reabrir', () => {
    expect(podeMover('novo', 'em_tratamento')).toBe(true);
    expect(podeMover('em_tratamento', 'resolvido')).toBe(true);
    expect(podeMover('resolvido', 'em_tratamento')).toBe(true);
    expect(podeMover('novo', 'resolvido')).toBe(false);
    expect(podeMover('em_tratamento', 'novo')).toBe(false);
    expect(podeMover('resolvido', 'novo')).toBe(false);
    expect(podeMover('cancelado', 'em_tratamento')).toBe(false);
    expect(podeMover('novo', 'novo')).toBe(false);
  });
});

describe('prazo e atraso', () => {
  const aberto = new Date('2026-11-27T10:00:00-04:00');
  const prazo = prazoDoChamado(aberto, 3);

  it('soma os dias da categoria', () => {
    expect(prazo.toISOString()).toBe(new Date('2026-11-30T10:00:00-04:00').toISOString());
  });

  it('atrasa só depois do prazo (fronteira exata ainda no prazo)', () => {
    const noLimite = new Date(prazo.getTime());
    const umMsDepois = new Date(prazo.getTime() + 1);
    expect(atrasado({ etapa: 'novo', prazoEm: prazo, agora: noLimite })).toBe(false);
    expect(atrasado({ etapa: 'novo', prazoEm: prazo, agora: umMsDepois })).toBe(true);
    expect(atrasado({ etapa: 'em_tratamento', prazoEm: prazo, agora: umMsDepois })).toBe(true);
    expect(atrasado({ etapa: 'resolvido', prazoEm: prazo, agora: umMsDepois })).toBe(false);
    expect(atrasado({ etapa: 'cancelado', prazoEm: prazo, agora: umMsDepois })).toBe(false);
  });

  it('marca "vence hoje" no dia de Cuiabá do prazo', () => {
    const manhaDoPrazo = new Date('2026-11-30T07:00:00-04:00');
    const vespera = new Date('2026-11-29T23:00:00-04:00');
    expect(situacaoPrazo({ etapa: 'novo', prazoEm: prazo, agora: manhaDoPrazo })).toBe(
      'vence_hoje',
    );
    expect(situacaoPrazo({ etapa: 'novo', prazoEm: prazo, agora: vespera })).toBe('no_prazo');
    expect(
      situacaoPrazo({ etapa: 'novo', prazoEm: prazo, agora: new Date(prazo.getTime() + 1) }),
    ).toBe('atrasado');
    expect(situacaoPrazo({ etapa: 'resolvido', prazoEm: prazo, agora: manhaDoPrazo })).toBe(
      'no_prazo',
    );
  });
});

describe('categoriaPorNome', () => {
  it('ignora acento, caixa e espaços', () => {
    expect(normalizarTexto('  Elétrica  ')).toBe('eletrica');
    expect(categoriaPorNome('ELETRICA', CATEGORIAS_CHAMADO_C5)?.nome).toBe('Elétrica');
    expect(categoriaPorNome('oleo', CATEGORIAS_CHAMADO_C5)?.nome).toBe('Óleo');
    expect(categoriaPorNome('Luz de  alerta', CATEGORIAS_CHAMADO_C5)?.nome).toBe('Luz de alerta');
  });

  it('entende os nomes do agente e cai em "Outro" sem par', () => {
    expect(categoriaPorNome('pneus', CATEGORIAS_CHAMADO_C5)).toMatchObject({
      nome: 'Pneu',
      prazoDias: 3,
      evidenciaObrigatoria: true,
    });
    expect(categoriaPorNome('funilaria', CATEGORIAS_CHAMADO_C5)?.nome).toBe('Lataria');
    expect(categoriaPorNome('mecanica', CATEGORIAS_CHAMADO_C5)?.nome).toBe('Motor');
    expect(categoriaPorNome('vidros', CATEGORIAS_CHAMADO_C5)?.nome).toBe('Vidro');
    expect(categoriaPorNome('documentacao', CATEGORIAS_CHAMADO_C5)?.nome).toBe('Outro');
    expect(categoriaPorNome('x', [])).toBeUndefined();
  });

  it('tem as 11 categorias do C5', () => {
    expect(CATEGORIAS_CHAMADO_C5).toHaveLength(11);
    expect(CATEGORIAS_CHAMADO_C5.filter((c) => c.evidenciaObrigatoria).map((c) => c.nome)).toEqual([
      'Pneu',
      'Lataria',
      'Vidro',
    ]);
  });
});

describe('protocolo do chamado', () => {
  it('não repete o bug do protótipo na virada do mês (30/11 → 01/12)', () => {
    const noite = new Date('2026-11-30T23:30:00-04:00');
    const madrugada = new Date('2026-12-01T00:10:00-04:00');
    expect(protocoloDoChamado(noite, 'OS-20261130-0006')).toBe('OS-20261130-0007');
    // o último do dia 01/12 ainda não existe: o sequencial recomeça
    expect(diaCodigoOs(madrugada)).toBe('20261201');
    expect(protocoloDoChamado(madrugada, null)).toBe('OS-20261201-0001');
  });

  it('vira o ano no dia 31/12 em Cuiabá', () => {
    expect(protocoloDoChamado(new Date('2026-12-31T23:59:00-04:00'), null)).toBe(
      'OS-20261231-0001',
    );
    expect(protocoloDoChamado(new Date('2027-01-01T03:59:00Z'), null)).toBe('OS-20261231-0001');
    expect(protocoloDoChamado(new Date('2027-01-01T04:00:00Z'), null)).toBe('OS-20270101-0001');
  });
});
