import { describe, expect, it } from 'vitest';
import {
  codigoItem,
  codigoNovaPergunta,
  diffModeloChecklist,
  diffVazio,
  resumoDiffModeloChecklist,
  validarModeloChecklist,
  type ModeloChecklistEditavel,
  type PerguntaModeloChecklist,
} from './modelo-checklist';

const pergunta = (p: Partial<PerguntaModeloChecklist> & { id: string | null; rotulo: string }) => ({
  tipo: 'sim_nao' as const,
  ativo: true,
  abreChamado: false,
  respostaProblema: 'sim' as const,
  categoriaChamado: null,
  ...p,
});

const ATUAL: ModeloChecklistEditavel = {
  fotos: [
    { id: 'f1', posicao: 'frente', rotulo: 'Frente', ativo: true },
    { id: 'f2', posicao: 'traseira', rotulo: 'Traseira', ativo: true },
    { id: 'f5', posicao: 'painel_hodometro', rotulo: 'Painel (hodômetro)', ativo: true },
  ],
  perguntas: [
    pergunta({
      id: 'p1',
      rotulo: 'Algum barulho ou defeito?',
      abreChamado: true,
      categoriaChamado: 'Motor',
    }),
    pergunta({ id: 'p2', rotulo: 'Pneus em bom estado?', respostaProblema: 'nao' }),
    pergunta({ id: 'i1', rotulo: 'Farol esquerdo', tipo: 'ok_nok', respostaProblema: null }),
  ],
};

describe('validarModeloChecklist', () => {
  it('modelo do seed é válido', () => {
    expect(validarModeloChecklist(ATUAL)).toEqual([]);
  });

  it('exige uma pergunta ligada e a foto do painel', () => {
    const msgs = validarModeloChecklist({
      fotos: ATUAL.fotos.map((f) => ({ ...f, ativo: false })),
      perguntas: ATUAL.perguntas.map((p) => ({ ...p, ativo: false })),
    });
    expect(msgs).toEqual([
      'Deixe pelo menos uma pergunta ligada.',
      'A foto do painel não pode ser desligada: é dela que a IA lê o hodômetro.',
    ]);
  });

  it('categoria, resposta-problema, tamanho e repetição', () => {
    const msgs = validarModeloChecklist({
      fotos: ATUAL.fotos,
      perguntas: [
        pergunta({ id: 'p1', rotulo: 'Algum barulho?', abreChamado: true }),
        pergunta({ id: null, rotulo: 'ALGUM barulho' }),
        pergunta({ id: null, rotulo: 'Oi' }),
        pergunta({ id: null, rotulo: '   ' }),
        pergunta({ id: null, rotulo: 'x'.repeat(121) }),
        pergunta({ id: null, rotulo: 'Vidro trincado?', categoriaChamado: 'Janela' }),
        pergunta({ id: null, rotulo: 'Cheiro estranho?', respostaProblema: null }),
      ],
    });
    expect(msgs).toEqual([
      'Escolha a categoria do chamado de: Algum barulho?.',
      'Pergunta repetida: ALGUM barulho.',
      'A pergunta precisa ter de 5 a 120 caracteres: Oi.',
      'A pergunta precisa ter de 5 a 120 caracteres: (vazia).',
      `A pergunta precisa ter de 5 a 120 caracteres: ${'x'.repeat(121)}.`,
      'Categoria de chamado desconhecida em: Vidro trincado?.',
      'Diga qual resposta é problema em: Cheiro estranho?.',
    ]);
  });

  it('com a versão atual, rótulo curto antigo passa; renomeado ou novo, não', () => {
    const atual: ModeloChecklistEditavel = {
      fotos: ATUAL.fotos,
      perguntas: [pergunta({ id: 'g1', rotulo: 'GPS', tipo: 'ok_nok', respostaProblema: null })],
    };
    expect(validarModeloChecklist(atual, atual)).toEqual([]);
    expect(validarModeloChecklist(atual)).toHaveLength(1);
    const renomeada = {
      ...atual,
      perguntas: [{ ...atual.perguntas[0]!, rotulo: 'GP' }, pergunta({ id: null, rotulo: 'Ok?' })],
    };
    expect(validarModeloChecklist(renomeada, atual)).toEqual([
      'A pergunta precisa ter de 5 a 120 caracteres: GP.',
      'A pergunta precisa ter de 5 a 120 caracteres: Ok?.',
    ]);
  });
});

describe('diffModeloChecklist', () => {
  it('sem mudança = vazio', () => {
    const d = diffModeloChecklist(ATUAL, ATUAL);
    expect(diffVazio(d)).toBe(true);
    expect(resumoDiffModeloChecklist(d)).toEqual([]);
  });

  it('foto, pergunta nova, ligada/desligada e alterada', () => {
    const novo: ModeloChecklistEditavel = {
      fotos: ATUAL.fotos.map((f) => (f.id === 'f2' ? { ...f, ativo: false } : f)),
      perguntas: [
        { ...ATUAL.perguntas[0]!, ativo: false },
        { ...ATUAL.perguntas[1]!, abreChamado: true, categoriaChamado: 'Pneu' },
        ATUAL.perguntas[2]!,
        pergunta({ id: null, rotulo: ' Luz de alerta acesa? ' }),
      ],
    };
    const d = diffModeloChecklist(ATUAL, novo);
    expect(d).toEqual({
      fotos: { ligadas: [], desligadas: ['Traseira'] },
      perguntas: {
        criadas: ['Luz de alerta acesa?'],
        ligadas: [],
        desligadas: ['Algum barulho ou defeito?'],
        alteradas: ['Pneus em bom estado?'],
      },
    });
    expect(diffVazio(d)).toBe(false);
    expect(resumoDiffModeloChecklist(d)).toEqual([
      'Foto desligada: Traseira',
      'Pergunta nova: Luz de alerta acesa?',
      'Pergunta desligada: Algum barulho ou defeito?',
      'Pergunta alterada: Pneus em bom estado?',
    ]);
  });

  it('plural, foto ligada e categoria sem "abre chamado" não conta', () => {
    const atual: ModeloChecklistEditavel = {
      fotos: ATUAL.fotos.map((f) => ({ ...f, ativo: f.posicao === 'painel_hodometro' })),
      perguntas: ATUAL.perguntas.map((p) => ({ ...p, ativo: false })),
    };
    const novo: ModeloChecklistEditavel = {
      fotos: [...ATUAL.fotos, { id: 'fx', posicao: 'outra', rotulo: 'Outra', ativo: true }],
      perguntas: [
        ...ATUAL.perguntas.map((p) => ({ ...p, rotulo: `${p.rotulo} (nova)` })),
        pergunta({ id: null, rotulo: 'Pergunta A?' }),
        pergunta({ id: null, rotulo: 'Pergunta B?' }),
      ],
    };
    const d = diffModeloChecklist(atual, novo);
    expect(resumoDiffModeloChecklist(d)).toEqual([
      'Fotos ligadas: Frente, Traseira',
      'Perguntas novas: Pergunta A?, Pergunta B?',
      'Perguntas ligadas: Algum barulho ou defeito? (nova), Pneus em bom estado? (nova), Farol esquerdo (nova)',
      'Perguntas alteradas: Algum barulho ou defeito? (nova), Pneus em bom estado? (nova), Farol esquerdo (nova)',
    ]);
    const soCategoria = diffModeloChecklist(ATUAL, {
      ...ATUAL,
      perguntas: ATUAL.perguntas.map((p) =>
        p.id === 'p2' ? { ...p, categoriaChamado: 'Pneu' } : p,
      ),
    });
    expect(diffVazio(soCategoria)).toBe(true);
    const desligadas = diffModeloChecklist(ATUAL, {
      fotos: ATUAL.fotos.map((f) => ({ ...f, ativo: false })),
      perguntas: ATUAL.perguntas.map((p) => ({ ...p, ativo: false })),
    });
    expect(resumoDiffModeloChecklist(desligadas)[0]).toBe(
      'Fotos desligadas: Frente, Traseira, Painel (hodômetro)',
    );
    expect(resumoDiffModeloChecklist(desligadas)[1]).toMatch(/^Perguntas desligadas: /);
  });
});

describe('codigos', () => {
  it('codigoItem e codigoNovaPergunta sem repetir', () => {
    expect(codigoItem('Óleo do motor')).toBe('oleo_do_motor');
    expect(codigoItem('  Luz de alerta acesa? ')).toBe('luz_de_alerta_acesa');
    expect(codigoNovaPergunta('Luz de alerta?', ['luz_alerta'])).toBe('luz_de_alerta');
    expect(codigoNovaPergunta('Luz de alerta?', ['luz_de_alerta', 'luz_de_alerta_2'])).toBe(
      'luz_de_alerta_3',
    );
    expect(codigoNovaPergunta('???', [])).toBe('pergunta');
  });
});
