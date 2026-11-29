import { describe, expect, it } from 'vitest';
import { MODELO_API, modelo } from './__fixtures__/respostas';
import { modeloChecklistSchema } from './api';
import {
  BLOCO_NOVAS,
  CATEGORIAS_CHAMADO,
  adicionarPergunta,
  alterarPergunta,
  alternarFoto,
  blocosDoRascunho,
  corpoNovaVersao,
  rascunhoInicial,
  removerPerguntaNova,
  resumoRascunho,
  validarRascunho,
} from './checklist';

const TRASEIRA = '7f000000-0000-4000-8000-000000000004';
const PAINEL = '7f000000-0000-4000-8000-000000000005';
const PNEUS = '7e000000-0000-4000-8000-000000000903';

describe('rascunho do checklist', () => {
  it('11 categorias da C5', () => {
    expect(CATEGORIAS_CHAMADO).toHaveLength(11);
    expect(CATEGORIAS_CHAMADO).toContain('Luz de alerta');
  });

  it('sem mudança: corpo vazio, sem resumo e válido (rótulo curto antigo passa)', () => {
    const m = modelo();
    const r = rascunhoInicial(m);
    expect(validarRascunho(m, r)).toEqual([]);
    expect(resumoRascunho(m, r)).toEqual([]);
    expect(corpoNovaVersao(m, r)).toEqual({ versao_base: 3, fotos: [], perguntas: [] });
    expect(blocosDoRascunho(r).map((b) => [b.titulo, b.perguntas.length])).toEqual([
      ['Perguntas da semana', 2],
      ['Luzes e sinais', 1],
      ['Documentos e cartões', 1],
    ]);
  });

  it('desligar foto, ligar "abre chamado" com categoria e adicionar pergunta', () => {
    const m = modelo();
    let r = rascunhoInicial(m);
    r = alternarFoto(r, TRASEIRA, false);
    r = alternarFoto(r, PAINEL, false); // travada: não muda
    r = alterarPergunta(r, PNEUS, { abreChamado: true });
    expect(validarRascunho(m, r)).toEqual([
      'Escolha a categoria do chamado de: Pneus em bom estado?.',
    ]);
    r = alterarPergunta(r, PNEUS, { categoriaChamado: 'Pneu' });
    r = adicionarPergunta(r, '  Vidros   sem trinca?  ');
    r = adicionarPergunta(r, '   ');
    expect(r.perguntas.at(-1)).toMatchObject({
      chave: 'nova-1',
      id: null,
      rotulo: 'Vidros sem trinca?',
      bloco: 'Perguntas da semana',
    });
    expect(validarRascunho(m, r)).toEqual([]);
    expect(resumoRascunho(m, r)).toEqual([
      'Foto desligada: Traseira',
      'Pergunta nova: Vidros sem trinca?',
      'Pergunta alterada: Pneus em bom estado?',
    ]);
    expect(corpoNovaVersao(m, r)).toEqual({
      versao_base: 3,
      fotos: [{ id: TRASEIRA, ativo: false }],
      perguntas: [
        {
          id: PNEUS,
          rotulo: 'Pneus em bom estado?',
          ativo: true,
          abre_chamado: true,
          resposta_problema: 'nao',
          categoria_chamado: 'Pneu',
        },
        {
          id: null,
          rotulo: 'Vidros sem trinca?',
          ativo: true,
          abre_chamado: false,
          resposta_problema: 'sim',
          categoria_chamado: null,
        },
      ],
    });
    expect(removerPerguntaNova(r, 'nova-1').perguntas).toHaveLength(4);
    // desligar "abre chamado" limpa a categoria
    expect(alterarPergunta(r, PNEUS, { abreChamado: false }).perguntas[1]).toMatchObject({
      categoriaChamado: null,
    });
  });

  it('sem bloco Sim/Não a pergunta nova vai para "Perguntas"; tudo desligado é inválido', () => {
    const m = modeloChecklistSchema.parse({
      ...MODELO_API,
      perguntas: MODELO_API.perguntas.filter((p) => p.tipo === 'ok_nok'),
    });
    let r = adicionarPergunta(rascunhoInicial(m), 'Algo novo?');
    expect(r.perguntas.at(-1)!.bloco).toBe(BLOCO_NOVAS);
    for (const p of r.perguntas) r = alterarPergunta(r, p.chave, { ativo: false });
    expect(validarRascunho(m, r)).toContain('Deixe pelo menos uma pergunta ligada.');
  });
});
