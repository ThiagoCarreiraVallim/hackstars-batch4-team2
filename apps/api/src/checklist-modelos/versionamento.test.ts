import { describe, expect, it } from 'vitest';
import {
  BLOCO_LUZES_ID,
  BLOCO_PERGUNTAS_ID,
  F_FRENTE,
  F_PAINEL,
  F_TRASEIRA,
  I_FAROL,
  I_TEXTO,
  MODELO_ID,
  P_BARULHO,
  P_PNEUS,
  idsSequenciais,
  modeloFalso,
} from './__fixtures__/modelo';
import { novaVersaoSchema } from './checklist-versoes.schema';
import {
  BLOCO_PERGUNTAS,
  aplicarEdicao,
  configuracaoDaRegra,
  paraConfiguracao,
  planoNovaVersao,
  regrasDaVersao,
} from './versionamento';

const AGORA = new Date('2026-11-28T12:00:00Z');
const corpo = (c: unknown) => novaVersaoSchema.parse(c);

describe('leitura do modelo', () => {
  it('fotos com a do painel travada e perguntas Sim/Não e OK/NOK com a regra', () => {
    const c = paraConfiguracao(modeloFalso());
    expect(c).toMatchObject({
      id: MODELO_ID,
      versao: 1,
      atualizadoEm: new Date('2026-11-01T12:00:00Z'),
    });
    expect(c.fotos.map((f) => [f.rotulo, f.travada])).toEqual([
      ['Frente', false],
      ['Traseira', false],
      ['Painel (hodômetro)', true],
    ]);
    expect(c.perguntas).toEqual([
      expect.objectContaining({
        id: P_BARULHO,
        bloco: 'Perguntas da semana',
        tipo: 'sim_nao',
        abreChamado: true,
        categoriaChamado: 'Motor',
        respostaProblema: 'sim',
      }),
      expect.objectContaining({
        id: P_PNEUS,
        abreChamado: false,
        categoriaChamado: null,
        respostaProblema: 'nao',
      }),
      expect.objectContaining({ id: I_FAROL, tipo: 'ok_nok', respostaProblema: null }),
    ]);
    // item de texto não é pergunta editável; bloco inativo some
    const semLuzes = paraConfiguracao(
      modeloFalso({
        blocos: modeloFalso().blocos.map((b) =>
          b.id === BLOCO_LUZES_ID ? { ...b, ativo: false } : b,
        ),
      }),
    );
    expect(semLuzes.perguntas.map((p) => p.id)).toEqual([P_BARULHO, P_PNEUS]);
  });

  it('configuracaoDaRegra sem regra: "Sim" é problema e não abre chamado', () => {
    expect(configuracaoDaRegra([], 'x', 'sim_nao')).toEqual({
      abreChamado: false,
      categoriaChamado: null,
      respostaProblema: 'sim',
    });
    expect(configuracaoDaRegra([], 'x', 'ok_nok').respostaProblema).toBeNull();
  });
});

describe('aplicarEdicao', () => {
  it('aplica foto, pergunta existente e nova; o que não veio fica igual', () => {
    const { atual, novo, erros } = aplicarEdicao(
      modeloFalso(),
      corpo({
        versaoBase: 1,
        fotos: [{ id: F_TRASEIRA, ativo: false }],
        perguntas: [
          {
            id: P_PNEUS,
            rotulo: ' Pneus em bom estado? ',
            ativo: true,
            abreChamado: true,
            categoriaChamado: 'Pneu',
          },
          {
            rotulo: 'Luz de alerta acesa?',
            ativo: true,
            abreChamado: true,
            categoriaChamado: 'Luz de alerta',
          },
          {
            id: I_FAROL,
            rotulo: 'Farol esquerdo',
            ativo: false,
            abreChamado: true,
            respostaProblema: 'sim',
          },
        ],
      }),
    );
    expect(erros).toEqual([]);
    expect(atual.fotos.find((f) => f.id === F_TRASEIRA)?.ativo).toBe(true);
    expect(novo.fotos.find((f) => f.id === F_TRASEIRA)?.ativo).toBe(false);
    expect(novo.perguntas).toHaveLength(4);
    expect(novo.perguntas[0]).toMatchObject({
      id: P_BARULHO,
      abreChamado: true,
      categoriaChamado: 'Motor',
    });
    expect(novo.perguntas[1]).toMatchObject({
      rotulo: 'Pneus em bom estado?',
      abreChamado: true,
      categoriaChamado: 'Pneu',
      respostaProblema: 'nao',
    });
    // ok_nok não tem resposta-problema; abre chamado sem categoria fica para a validação
    expect(novo.perguntas[2]).toMatchObject({
      id: I_FAROL,
      ativo: false,
      respostaProblema: null,
      categoriaChamado: null,
    });
    expect(novo.perguntas[3]).toMatchObject({
      id: null,
      tipo: 'sim_nao',
      respostaProblema: 'sim',
      categoriaChamado: 'Luz de alerta',
    });
  });

  it('desligar "abre chamado" limpa a categoria; ids de outra versão viram erro', () => {
    const { novo, erros } = aplicarEdicao(
      modeloFalso(),
      corpo({
        versaoBase: 1,
        fotos: [{ id: '00000000-0000-4000-8000-000000000001', ativo: false }],
        perguntas: [
          { id: P_BARULHO, rotulo: 'Algum barulho ou defeito?', ativo: true, abreChamado: false },
          { id: '00000000-0000-4000-8000-000000000002', rotulo: 'Fantasma?', ativo: true },
          { rotulo: 'Sem chamado?', ativo: true, categoriaChamado: 'Motor' },
        ],
      }),
    );
    expect(novo.perguntas[0]).toMatchObject({ abreChamado: false, categoriaChamado: null });
    expect(novo.perguntas.at(-1)).toMatchObject({ abreChamado: false, categoriaChamado: null });
    expect(erros).toEqual([
      'Foto que não é desta versão do checklist.',
      'Pergunta que não é desta versão do checklist.',
    ]);
  });
});

describe('regrasDaVersao', () => {
  it('troca só as abrir_chamado dos itens editados e mantém as outras', () => {
    const regras = regrasDaVersao(modeloFalso().regras, [
      {
        codigo: 'barulho_defeito',
        tipo: 'sim_nao',
        abreChamado: false,
        respostaProblema: 'sim',
        categoriaChamado: null,
      },
      {
        codigo: 'pneus_bom_estado',
        tipo: 'sim_nao',
        abreChamado: true,
        respostaProblema: 'nao',
        categoriaChamado: 'Pneu',
      },
      {
        codigo: 'farol_esquerdo',
        tipo: 'ok_nok',
        abreChamado: true,
        respostaProblema: null,
        categoriaChamado: 'Elétrica',
      },
      {
        codigo: 'nova',
        tipo: 'sim_nao',
        abreChamado: false,
        respostaProblema: null,
        categoriaChamado: null,
      },
    ]);
    expect(regras).toEqual([
      { se: { item: 'km', resposta: 'divergente' }, entao: 'pedir_foto', alvo: 'painel_hodometro' },
      { se: { item: 'pneus_bom_estado', resposta: 'nao' }, entao: 'abrir_chamado', alvo: 'Pneu' },
      { se: { item: 'farol_esquerdo', resposta: 'nok' }, entao: 'abrir_chamado', alvo: 'Elétrica' },
    ]);
  });
});

describe('planoNovaVersao', () => {
  it('versão + 1, cópia de blocos/itens/fotos com ids novos e o mesmo código de item', () => {
    const m = modeloFalso();
    const { novo } = aplicarEdicao(
      m,
      corpo({
        versaoBase: 1,
        fotos: [{ id: F_TRASEIRA, ativo: false }],
        perguntas: [
          { id: P_BARULHO, rotulo: 'Algum barulho ou defeito?', ativo: true, ordem: 7 },
          {
            rotulo: 'Algum barulho ou defeito novo?',
            ativo: true,
            abreChamado: true,
            categoriaChamado: 'Motor',
          },
          { rotulo: 'Pneus em bom estado', ativo: true, respostaProblema: 'nao' },
        ],
      }),
    );
    const p = planoNovaVersao(m, novo, 'sub-g', AGORA, idsSequenciais());
    expect(p.anteriorId).toBe(MODELO_ID);
    expect(p.versaoBase).toBe(1);
    expect(p.modelo).toMatchObject({
      codigo: 'c1-semanal',
      versao: 2,
      ativo: true,
      atualizadoPor: 'sub-g',
      simulado: false,
      criadoEm: AGORA,
    });
    expect(p.blocos).toHaveLength(3);
    expect(p.blocos.every((b) => b.modeloId === p.modelo.id && b.id !== BLOCO_PERGUNTAS_ID)).toBe(
      true,
    );
    const codigos = p.itens.map((i) => i.codigo);
    expect(codigos).toEqual([
      'barulho_defeito',
      'pneus_bom_estado',
      'farol_esquerdo',
      'outros_problemas',
      'algum_barulho_ou_defeito_novo',
      'pneus_em_bom_estado',
    ]);
    const blocoPerguntas = p.blocos[0]!.id;
    expect(p.itens[0]).toMatchObject({ ordem: 7, blocoId: blocoPerguntas });
    expect(p.itens.slice(4).map((i) => [i.blocoId, i.tipo, i.ordem])).toEqual([
      [blocoPerguntas, 'sim_nao', 8],
      [blocoPerguntas, 'sim_nao', 9],
    ]);
    expect(p.itens.find((i) => i.codigo === 'outros_problemas')).toMatchObject({ tipo: 'texto' });
    expect(p.fotos.map((f) => [f.posicao, f.ativo])).toEqual([
      ['frente', true],
      ['traseira', false],
      ['painel_hodometro', true],
    ]);
    expect(p.fotos[0]).toMatchObject({
      fotosModelo: ['modelos/frente.jpg'],
      modeloId: p.modelo.id,
    });
    expect(p.fotos.some((f) => f.id === F_FRENTE || f.id === F_PAINEL)).toBe(false);
    expect(p.modelo.regras).toEqual(
      expect.arrayContaining([
        {
          se: { item: 'algum_barulho_ou_defeito_novo', resposta: 'sim' },
          entao: 'abrir_chamado',
          alvo: 'Motor',
        },
        { se: { item: 'pneus_em_bom_estado', resposta: 'nao' }, entao: 'abrir_chamado' },
        { se: { item: 'pneus_bom_estado', resposta: 'nao' }, entao: 'abrir_chamado' },
      ]),
    );
  });

  it('sem bloco Sim/Não: cria o bloco "Perguntas" antes dos outros', () => {
    const base = modeloFalso();
    const m = modeloFalso({
      blocos: base.blocos.filter((b) => b.id !== BLOCO_PERGUNTAS_ID),
      itens: base.itens.filter((i) => i.blocoId !== BLOCO_PERGUNTAS_ID),
    });
    const { novo } = aplicarEdicao(
      m,
      corpo({ versaoBase: 1, perguntas: [{ rotulo: 'Farol esquerdo?', ativo: true }] }),
    );
    const p = planoNovaVersao(m, novo, 'sub-g', AGORA, idsSequenciais());
    const bloco = p.blocos.find((b) => b.titulo === BLOCO_PERGUNTAS)!;
    expect(bloco.ordem).toBe(-1);
    const nova = p.itens.find((i) => i.blocoId === bloco.id)!;
    // o código não repete o do item OK/NOK
    expect(nova).toMatchObject({ codigo: 'farol_esquerdo_2', ordem: 1, tipo: 'sim_nao' });
    expect(p.itens.find((i) => i.id && i.codigo === 'outros_problemas')).toBeDefined();
    expect(I_TEXTO).toBeTruthy();
  });
});
