import { describe, expect, it } from 'vitest';
import { comConversaNoTopo, filtrarConversas, queryComConversa } from './conversas';

const c = (id: string, titulo: string) => ({
  id,
  titulo,
  criadoEm: '2026-11-01T10:00:00.000Z',
  atualizadoEm: '2026-11-01T10:00:00.000Z',
});

describe('filtrarConversas', () => {
  const lista = [c('1', 'Gasto de diesel'), c('2', 'Bloqueios em Sinop')];
  it('busca sem acento e sem caixa; termo vazio devolve tudo', () => {
    expect(filtrarConversas(lista, 'DIÉSEL').map((x) => x.id)).toEqual(['1']);
    expect(filtrarConversas(lista, '  ')).toBe(lista);
    expect(filtrarConversas(lista, 'frota')).toEqual([]);
  });
});

describe('comConversaNoTopo', () => {
  const agora = new Date('2026-11-02T12:00:00.000Z');
  it('conversa nova entra no topo com o título da pergunta', () => {
    const lista = comConversaNoTopo([c('1', 'A')], '2', 'quanto gastamos de diesel?', agora);
    expect(lista.map((x) => [x.id, x.titulo])).toEqual([
      ['2', 'quanto gastamos de diesel?'],
      ['1', 'A'],
    ]);
    expect(lista[0]!.atualizadoEm).toBe(agora.toISOString());
  });

  it('conversa existente sobe sem trocar o título', () => {
    const lista = comConversaNoTopo([c('1', 'A'), c('2', 'B')], '2', undefined, agora);
    expect(lista.map((x) => [x.id, x.titulo])).toEqual([
      ['2', 'B'],
      ['1', 'A'],
    ]);
  });
});

describe('queryComConversa', () => {
  it('põe ou tira a conversa e mantém o resto', () => {
    expect(queryComConversa('?filial_id=x', 'abc')).toBe('?filial_id=x&conversa=abc');
    expect(queryComConversa('?conversa=abc&filial_id=x', undefined)).toBe('?filial_id=x');
    expect(queryComConversa('', undefined)).toBe('');
  });
});
