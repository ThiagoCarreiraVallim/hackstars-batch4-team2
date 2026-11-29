import { describe, expect, it } from 'vitest';
import { formatarDataHoraCompleta, nomeDoAutor, rodapeVersao } from './apresentacao';

describe('apresentação de /configuracoes', () => {
  it('data e hora de Cuiabá com o ano', () => {
    expect(formatarDataHoraCompleta(new Date('2026-11-28T14:01:00Z'))).toBe('28/11/2026 10:01');
  });

  it('nome do autor: cadastro, seed, agente, dev ou genérico', () => {
    expect(nomeDoAutor(' Gestora ', 'sub-1')).toBe('Gestora');
    expect(nomeDoAutor(null, 'seed')).toBe('carga inicial');
    expect(nomeDoAutor(null, 'servico')).toBe('agente');
    expect(nomeDoAutor('', 'dev')).toBe('desenvolvimento');
    expect(nomeDoAutor(null, 'sub-x')).toBe('gestão de frota');
  });

  it('rodapé da versão', () => {
    expect(
      rodapeVersao({
        versao: 4,
        atualizadoPorNome: 'Gestora Teste',
        atualizadoPor: 'sub-g',
        atualizadoEm: new Date('2026-11-28T14:01:00Z'),
      }),
    ).toBe('Versão 4 · alterada por Gestora Teste em 28/11/2026 10:01');
  });
});
