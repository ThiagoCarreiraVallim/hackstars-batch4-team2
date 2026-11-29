import { LeitorSse, lerEventoChat, type QuadroChat } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { CONVERSA, quadro, turnosDaFixture } from './__fixtures__/chat';
import {
  ESTADO_INICIAL,
  MSG_ERRO_TURNO,
  confirmacaoPendente,
  estadoDoHistorico,
  reduzirChat,
  textoDaMensagem,
  textoDoConteudo,
  type EstadoChat,
} from './estado';

function eventos(texto: string): QuadroChat[] {
  return new LeitorSse()
    .empurrar(texto)
    .map(lerEventoChat)
    .filter((q): q is QuadroChat => q !== null);
}

function aplicar(estado: EstadoChat, texto: string): EstadoChat {
  return eventos(texto).reduce((e, q) => reduzirChat(e, { tipo: 'evento', quadro: q }), estado);
}

const perguntar = (e: EstadoChat, texto = 'quanto gastamos de diesel?', id = 't1') =>
  reduzirChat(e, { tipo: 'perguntar', id, texto });

describe('reduzirChat com a fixture do agente', () => {
  const [ok, confirmacao, erro] = turnosDaFixture();

  it('turno com texto, plano, ferramenta e artefato', () => {
    const inicio = perguntar(ESTADO_INICIAL);
    expect(inicio.enviando).toBe(true);
    expect(inicio.mensagens.map((m) => [m.papel, m.emCurso])).toEqual([
      ['usuario', false],
      ['assistente', true],
    ]);

    const fim = aplicar(inicio, ok);
    const resposta = fim.mensagens[1]!;
    expect(fim.conversaId).toBe('c1');
    expect(fim.enviando).toBe(false);
    expect(resposta.emCurso).toBe(false);
    expect(textoDaMensagem(resposta)).toBe(
      'Em outubro de 2026, o diesel custou R$ 12.345,67 (12,5% acima de setembro).',
    );
    expect(resposta.ferramentas).toEqual([
      { id: 'call-1', nome: 'gastos_por_periodo', args: { de: '2026-10-01', ate: '2026-10-31' } },
    ]);
    expect(resposta.artefatos.map((a) => [a.toolCallId, a.kind])).toEqual([['call-1', 'metric']]);
    // o turno completou: o plano fica todo feito
    expect(resposta.plano?.map((p) => p.status)).toEqual(['done', 'done']);
    expect(resposta.erro).toBeUndefined();
  });

  it('enquanto o turno corre, o plano mostra o status que veio', () => {
    const [start, plan] = eventos(ok);
    let e = perguntar(ESTADO_INICIAL);
    e = reduzirChat(e, { tipo: 'evento', quadro: start! });
    e = reduzirChat(e, { tipo: 'evento', quadro: plan! });
    expect(e.mensagens[1]!.plano?.map((p) => p.status)).toEqual(['pending', 'pending']);
    expect(e.mensagens[1]!.emCurso).toBe(true);
  });

  it('portão: a confirmação fica pendente e "decidir" retoma com nova resposta', () => {
    const e = aplicar(
      perguntar(aplicar(perguntar(ESTADO_INICIAL), ok), 'aprova o RQX1A23', 't2'),
      confirmacao,
    );
    const pendente = confirmacaoPendente(e);
    expect(pendente?.confirmacao?.acoes[0]?.ferramenta).toBe('aprovar_checklists');
    expect(pendente?.confirmacao?.texto).toContain('Confirma?');
    expect(e.enviando).toBe(false);

    const decidido = reduzirChat(e, { tipo: 'decidir', id: 't3', aprovado: true });
    expect(decidido.enviando).toBe(true);
    expect(confirmacaoPendente(decidido)).toBeNull();
    expect(decidido.mensagens.find((m) => m.id === pendente!.id)?.decisao).toBe('confirmado');
    expect(decidido.mensagens.at(-1)).toMatchObject({ papel: 'assistente', emCurso: true });

    // sem pendente, decidir não faz nada
    expect(reduzirChat(decidido, { tipo: 'decidir', id: 't4', aprovado: false })).toBe(decidido);
    const cancelado = reduzirChat(e, { tipo: 'decidir', id: 't3', aprovado: false });
    expect(cancelado.mensagens.find((m) => m.id === pendente!.id)?.decisao).toBe('cancelado');
  });

  it('erro do agente vira o aviso da resposta', () => {
    const e = aplicar(perguntar(ESTADO_INICIAL), erro);
    expect(e.mensagens[1]!.erro).toContain('Não consegui consultar o sistema da frota');
    expect(e.enviando).toBe(false);
  });
});

describe('reduzirChat com eventos simulados', () => {
  const inicio = perguntar(ESTADO_INICIAL);
  const pedaco = (content: unknown, id = 'a1', no = 'agente') =>
    quadro('messages', [{ type: 'AIMessageChunk', content, id }, { langgraph_node: no }]);

  it('soma os pedaços do texto; ignora outro nó e pedaço vazio', () => {
    const e = aplicar(
      inicio,
      pedaco('Em outubro, ') +
        pedaco('R$ 1,00.') +
        pedaco('{"passos":[]}', 'p1', 'planejar') +
        pedaco(''),
    );
    expect(textoDaMensagem(e.mensagens[1]!)).toBe('Em outubro, R$ 1,00.');
  });

  it('resposta reprovada sai (remove) e o messages/complete vale mais que os pedaços', () => {
    let e = aplicar(inicio, pedaco('R$ 99,00', 'a1'));
    e = aplicar(e, quadro('updates', { validar: { messages: [{ type: 'remove', id: 'a1' }] } }));
    expect(textoDaMensagem(e.mensagens[1]!)).toBe('');
    e = aplicar(e, pedaco('R$ 1,0', 'a2') + pedaco('0.', 'a2'));
    e = aplicar(
      e,
      quadro('messages/complete', [
        { type: 'human', content: 'pergunta' },
        { type: 'ai', content: [{ type: 'text', text: 'Final: R$ 1,00.' }], id: 'a2' },
      ]),
    );
    expect(textoDaMensagem(e.mensagens[1]!)).toBe('Final: R$ 1,00.');
    // complete sem texto não apaga o que já está na tela
    e = aplicar(e, quadro('messages/complete', [{ type: 'ai', content: '' }]));
    expect(textoDaMensagem(e.mensagens[1]!)).toBe('Final: R$ 1,00.');
  });

  it('artefato da mesma chamada substitui o anterior', () => {
    const artefato = (value: number) =>
      quadro('artifact', { toolCallId: 'c1', kind: 'metric', title: 'X', value, unit: 'km' });
    const e = aplicar(inicio, artefato(1) + artefato(2));
    expect(e.mensagens[1]!.artefatos).toHaveLength(1);
    expect(e.mensagens[1]!.artefatos[0]).toMatchObject({ value: 2 });
  });

  it('done com erro sem evento error usa a mensagem padrão', () => {
    const e = aplicar(inicio, quadro('done', { status: 'error', durationMs: 1, ferramentas: [] }));
    expect(e.mensagens[1]!.erro).toBe(MSG_ERRO_TURNO);
  });

  it('falhar e parar encerram a resposta em curso', () => {
    const falhou = reduzirChat(inicio, { tipo: 'falhar', mensagem: 'caiu' });
    expect(falhou.mensagens[1]).toMatchObject({ erro: 'caiu', emCurso: false });
    expect(falhou.enviando).toBe(false);
    const parou = reduzirChat(inicio, { tipo: 'parar' });
    expect(parou.mensagens[1]).toMatchObject({ emCurso: false });
    expect(parou.mensagens[1]!.erro).toBeUndefined();
    // sem resposta em curso, nada muda
    expect(reduzirChat(ESTADO_INICIAL, { tipo: 'parar' }).mensagens).toEqual([]);
  });
});

describe('estadoDoHistorico', () => {
  it('monta as falas e os artefatos', () => {
    const e = reduzirChat(ESTADO_INICIAL, { tipo: 'carregar', conversa: CONVERSA });
    expect(e.conversaId).toBe(CONVERSA.id);
    expect(e.mensagens.map((m) => [m.papel, textoDaMensagem(m)])).toEqual([
      ['usuario', 'quanto gastamos de diesel?'],
      ['assistente', 'R$ 12.345,67.'],
    ]);
    expect(e.mensagens[1]!.artefatos).toHaveLength(1);
    expect(e.mensagens[1]!.ferramentas).toEqual([]);
    expect(reduzirChat(e, { tipo: 'carregar', conversa: null })).toBe(ESTADO_INICIAL);
  });

  it('a chamada de cada artefato do histórico volta como ferramenta (#107)', () => {
    const chamada = { id: 'call-metric', nome: 'gastos_por_periodo', args: { de: '2026-10' } };
    const conversa = {
      ...CONVERSA,
      mensagens: CONVERSA.mensagens.map((m) =>
        m.papel === 'assistente' ? { ...m, chamadas: [chamada] } : m,
      ),
    };
    const e = reduzirChat(ESTADO_INICIAL, { tipo: 'carregar', conversa });
    expect(e.mensagens[1]!.ferramentas).toEqual([chamada]);
  });

  it('a confirmação pendente vai na última resposta (ou numa nova)', () => {
    const pendente = {
      tipo: 'confirmacao' as const,
      acoes: [
        {
          tool_call_id: 'c',
          ferramenta: 'aprovar_checklists',
          titulo: 'Aprovar',
          argumentos: {},
          resumo: 'Aprovar o checklist',
        },
      ],
      texto: 'Aprovar o checklist. Confirma?',
    };
    expect(confirmacaoPendente(estadoDoHistorico({ ...CONVERSA, pendente }))?.id).toBe('h2');
    const soPergunta = estadoDoHistorico({
      ...CONVERSA,
      mensagens: [{ id: null, papel: 'usuario', texto: 'aprova', artefatos: [] }],
      pendente,
    });
    expect(soPergunta.mensagens.map((m) => m.papel)).toEqual(['usuario', 'assistente']);
    expect(confirmacaoPendente(soPergunta)?.confirmacao?.texto).toContain('Confirma?');
  });
});

describe('textoDoConteudo', () => {
  it('aceita texto puro e blocos do LangChain', () => {
    expect(textoDoConteudo('oi')).toBe('oi');
    expect(textoDoConteudo(['a', { type: 'text', text: 'b' }, { type: 'image_url' }])).toBe('ab');
    expect(textoDoConteudo(undefined)).toBe('');
  });
});
