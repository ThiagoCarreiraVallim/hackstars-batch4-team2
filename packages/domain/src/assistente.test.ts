import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EVENTOS_CHAT,
  LeitorSse,
  eventoArtifactSchema,
  eventoDoneSchema,
  lerEventoChat,
  pedidoChatSchema,
  podeUsarAssistente,
  tituloDaConversa,
  type QuadroChat,
} from './assistente';

// gravado pelo teste de contrato do agente (apps/agent/tests/test_analitico_eventos.py)
const TRANSCRIPT = readFileSync(
  fileURLToPath(new URL('./__fixtures__/chat-sse.txt', import.meta.url)),
  'utf-8',
);

describe('contrato SSE do chat (transcript do agente)', () => {
  const quadros = new LeitorSse().empurrar(TRANSCRIPT);
  const eventos = quadros.map(lerEventoChat);

  it('todo quadro que o agente emite passa no schema', () => {
    expect(quadros.length).toBeGreaterThan(10);
    quadros.forEach((q, i) => expect(eventos[i], `${q.evento}: ${q.data}`).not.toBeNull());
  });

  it('cobre todos os eventos do contrato', () => {
    expect(new Set(quadros.map((q) => q.evento))).toEqual(new Set(EVENTOS_CHAT));
  });

  it('cada turno vai de start a done', () => {
    const turnos: QuadroChat[][] = [];
    for (const e of eventos as QuadroChat[]) {
      if (e.evento === 'start') turnos.push([]);
      turnos.at(-1)!.push(e);
    }
    expect(turnos.map((t) => t.at(-1)?.evento)).toEqual(['done', 'done', 'done']);
    const status = turnos.map((t) => {
      const fim = t.at(-1)!;
      return fim.evento === 'done' ? fim.dados.status : null;
    });
    expect(status).toEqual(['completed', 'interrupted', 'error']);
  });

  it('artefato e confirmação chegam tipados', () => {
    const artefato = eventos.find((e) => e?.evento === 'artifact');
    expect(artefato?.dados).toMatchObject({ toolCallId: 'call-1', kind: 'metric', value: 1234567 });
    const pausa = eventos.find((e) => e?.evento === 'updates' && '__interrupt__' in e.dados);
    expect(pausa?.evento === 'updates' && pausa.dados.__interrupt__?.[0]?.value.acoes[0]).toEqual(
      expect.objectContaining({ ferramenta: 'aprovar_checklists' }),
    );
  });
});

describe('LeitorSse', () => {
  it('junta pedaços, aceita \\r\\n, comentário e data em várias linhas', () => {
    const leitor = new LeitorSse();
    expect(leitor.empurrar('event: done\r\ndata: {"a"')).toEqual([]);
    expect(leitor.empurrar(':1}\r\n\r\n: keep-alive\n\ndata: x\ndata: y\n\nevent')).toEqual([
      { evento: 'done', data: '{"a":1}' },
      { evento: 'message', data: 'x\ny' },
    ]);
    // o resto "event" do pedaço anterior + ": start" = "event: start"
    expect(leitor.empurrar(': start\ndata\n\n')).toEqual([{ evento: 'start', data: '' }]);
  });
});

describe('lerEventoChat', () => {
  it('evento desconhecido, JSON torto ou fora do schema = null', () => {
    expect(lerEventoChat({ evento: 'usage', data: '{}' })).toBeNull();
    expect(lerEventoChat({ evento: 'done', data: '{' })).toBeNull();
    expect(lerEventoChat({ evento: 'done', data: '{"status":"cancelado"}' })).toBeNull();
    expect(lerEventoChat({ evento: 'start', data: '{"conversationId":"c","runId":"r"}' })).toEqual({
      evento: 'start',
      dados: { conversationId: 'c', runId: 'r' },
    });
  });

  it('done e artifact', () => {
    expect(eventoDoneSchema.parse({ status: 'error', durationMs: 3, ferramentas: [] })).toEqual({
      status: 'error',
      durationMs: 3,
      ferramentas: [],
    });
    const arquivo = {
      toolCallId: 'c1',
      kind: 'file',
      title: 'Planilha',
      url: 'https://x.exemplo/a.xlsx',
      name: 'a.xlsx',
      mimetype: 'application/octet-stream',
    };
    expect(eventoArtifactSchema.parse(arquivo)).toEqual(arquivo);
    expect(eventoArtifactSchema.safeParse({ ...arquivo, toolCallId: '' }).success).toBe(false);
    expect(eventoArtifactSchema.safeParse({ toolCallId: 'c1', kind: 'pizza' }).success).toBe(false);
  });
});

describe('pedidoChatSchema', () => {
  const conversaId = '6f1b6c2e-7d1c-4a55-9d7b-0f3c2b9a1e10';

  it('mensagem ou retomada, um dos dois', () => {
    expect(pedidoChatSchema.parse({ mensagem: '  oi  ' })).toEqual({ mensagem: 'oi' });
    expect(pedidoChatSchema.parse({ conversaId, retomada: { aprovado: false } })).toEqual({
      conversaId,
      retomada: { aprovado: false },
    });
    for (const ruim of [
      {},
      { mensagem: 'oi', retomada: { aprovado: true }, conversaId },
      { retomada: { aprovado: true } },
      { mensagem: '   ' },
      { mensagem: 'x'.repeat(2001) },
      { mensagem: 'oi', usuarioId: conversaId },
      { mensagem: 'oi', conversaId: 'x' },
    ]) {
      expect(pedidoChatSchema.safeParse(ruim).success, JSON.stringify(ruim)).toBe(false);
    }
  });
});

describe('podeUsarAssistente', () => {
  it('gestão sim; Operacional e papéis legados não (#127)', () => {
    expect(podeUsarAssistente(['condutor', 'diretoria'])).toBe(true);
    expect(podeUsarAssistente(['gestor_filial'])).toBe(true);
    expect(podeUsarAssistente(['gestao_frota'])).toBe(true);
    expect(podeUsarAssistente(['condutor'])).toBe(false);
    expect(podeUsarAssistente(['prestador'])).toBe(false);
    expect(podeUsarAssistente(['financeiro'])).toBe(false);
    expect(podeUsarAssistente(['admin_ti'])).toBe(false);
    expect(podeUsarAssistente([])).toBe(false);
  });
});

describe('tituloDaConversa', () => {
  it('uma linha, cortada na palavra', () => {
    expect(tituloDaConversa('  quanto gastamos\n de diesel?  ')).toBe('quanto gastamos de diesel?');
    expect(tituloDaConversa('   ')).toBe('Nova conversa');
    const longa =
      'quanto gastamos de diesel em Sinop, Sorriso e Lucas do Rio Verde em outubro e novembro?';
    const titulo = tituloDaConversa(longa);
    expect(titulo).toBe('quanto gastamos de diesel em Sinop, Sorriso e Lucas do Rio…');
    expect(titulo.length).toBeLessThanOrEqual(60);
    expect(tituloDaConversa('a'.repeat(80))).toBe(`${'a'.repeat(59)}…`);
  });
});
