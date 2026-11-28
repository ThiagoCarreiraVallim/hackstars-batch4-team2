import { describe, expect, it } from 'vitest';
import { lerPassagem, urlPassagem } from './campo-passagem';
import { obterPassagem } from './dados/operacao';

describe('fluxo peguei / devolvi / passar', () => {
  it('padrão: peguei, na etapa de fotos, com o primeiro condutor que pode receber', async () => {
    const p = await obterPassagem();
    expect(lerPassagem({}, p)).toEqual({
      modo: 'peguei',
      etapa: 'fotos',
      quem: 'marcos',
      fotos: 0,
      combustivel: '1/2',
      dano: 'nao',
      assinou: 0,
    });
  });

  it('peguei não tem a etapa "quem"; passar tem e aceita 2 assinaturas', async () => {
    const p = await obterPassagem();
    expect(lerPassagem({ modo: 'peguei', etapa: 'quem' }, p).etapa).toBe('fotos');
    const e = lerPassagem({ modo: 'passar', etapa: 'quem', assinou: '2', fotos: '9' }, p);
    expect(e).toMatchObject({ etapa: 'quem', assinou: 2, fotos: 0 });
    expect(lerPassagem({ modo: 'devolvi', assinou: '2' }, p).assinou).toBe(0);
    expect(lerPassagem({ modo: 'devolvi', etapa: 'feito' }, p).etapa).toBe('feito');
  });

  it('condutor com CNH vencida nunca é escolhido', async () => {
    const p = await obterPassagem();
    expect(lerPassagem({ modo: 'passar', quem: 'paulo' }, p).quem).toBe('marcos');
    expect(lerPassagem({ modo: 'passar', quem: 'rafael' }, p).quem).toBe('rafael');
  });

  it('monta a URL sem campos vazios', () => {
    expect(urlPassagem({ modo: 'devolvi', etapa: 'fotos', fotos: 2, combustivel: '' })).toBe(
      '/campo/passagem?modo=devolvi&etapa=fotos&fotos=2',
    );
  });
});
