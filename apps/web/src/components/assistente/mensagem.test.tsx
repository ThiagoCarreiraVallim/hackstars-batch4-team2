import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BARS, METRIC, evento } from '@/lib/assistente/__fixtures__/chat';
import { NOMES_VAZIOS } from '@/lib/assistente/destino';
import type { MensagemTela } from '@/lib/assistente/estado';
import { MensagemChat, Pensando, TextoResposta } from './mensagem';

const base: MensagemTela = {
  id: 'm',
  papel: 'assistente',
  segmentos: [],
  artefatos: [],
  ferramentas: [],
  plano: null,
  confirmacao: null,
  emCurso: false,
};

const render = (m: Partial<MensagemTela>) =>
  renderToStaticMarkup(
    <MensagemChat mensagem={{ ...base, ...m }} permitidos={['/painel']} nomes={NOMES_VAZIOS} />,
  );

describe('MensagemChat', () => {
  it('pergunta da pessoa à direita', () => {
    const html = render({ papel: 'usuario', segmentos: [{ id: 'p', texto: 'quanto gastamos?' }] });
    expect(html).toContain('justify-end');
    expect(html).toContain('Você: </span>quanto gastamos?');
  });

  it('resposta com aria-live, texto, plano e artefato', () => {
    const html = render({
      segmentos: [{ id: 'a', texto: 'Gasto de **R$ 12.345,67**.' }],
      plano: [{ id: '1', title: 'Ler o gasto', status: 'done' }],
      artefatos: [evento(METRIC, 'c1')],
      ferramentas: [{ id: 'c1', nome: 'gastos_por_periodo', args: {} }],
    });
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-busy="false"');
    expect(html).toContain('<strong class="font-semibold text-ink">R$ 12.345,67</strong>');
    expect(html).toContain('Plano de passos');
    expect(html).toContain('Gasto com diesel');
    // #107: o cartão com a consulta ganha o "Fixar no painel"
    expect(html).toContain('Fixar no painel');
  });

  it('gráfico com seletor de tipo; montar_grafico fixa pela consulta de origem (#134)', () => {
    const gastos = { id: 'c1', nome: 'gastos_por_periodo', args: {} };
    const montar = { id: 'c2', nome: 'montar_grafico', args: { fonte: 'c1', tipo: 'pizza' } };
    const fontes = new Map([['c1', { chamada: gastos, kind: 'bars' as const }]]);
    const html = renderToStaticMarkup(
      <MensagemChat
        mensagem={{
          ...base,
          artefatos: [evento({ ...BARS, visual: 'pizza' }, 'c2')],
          ferramentas: [montar],
        }}
        permitidos={['/painel']}
        nomes={NOMES_VAZIOS}
        fontes={fontes}
      />,
    );
    expect(html).toContain('aria-label="Tipo de gráfico"');
    expect(html).toMatch(/aria-checked="true"[^>]*aria-label="Pizza"/);
    expect(html).toContain('Fixar no painel');
    // sem a origem na conversa, o cartão fica sem o botão
    expect(render({ artefatos: [evento(BARS, 'c2')], ferramentas: [montar] })).not.toContain(
      'Fixar no painel',
    );
  });

  it('sem a chamada (ou em curso) não há "Fixar no painel"', () => {
    expect(render({ artefatos: [evento(METRIC, 'c1')] })).not.toContain('Fixar no painel');
    expect(
      render({
        emCurso: true,
        artefatos: [evento(METRIC, 'c1')],
        ferramentas: [{ id: 'c1', nome: 'gastos_por_periodo', args: {} }],
      }),
    ).not.toContain('Fixar no painel');
  });

  it('em curso sem texto: "Pensando…" ou a ferramenta em uso', () => {
    expect(render({ emCurso: true })).toContain('Pensando…');
    expect(
      render({
        emCurso: true,
        ferramentas: [{ id: 'c', nome: 'bloqueios_por_periodo', args: {} }],
      }),
    ).toContain('Consultando os bloqueios…');
    expect(render({ emCurso: true })).toContain('aria-busy="true"');
  });

  it('confirmação e erro', () => {
    const html = render({
      confirmacao: {
        tipo: 'confirmacao',
        acoes: [
          { tool_call_id: 'c', ferramenta: 'x', titulo: 'Aprovar', argumentos: {}, resumo: 'r' },
        ],
        texto: 'Confirma?',
      },
      erro: 'Não consegui consultar.',
    });
    expect(html).toContain('Confirmar');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Não consegui consultar.');
  });
});

describe('TextoResposta e Pensando', () => {
  it('listas e quebras de linha, sem HTML do modelo', () => {
    const html = renderToStaticMarkup(
      <TextoResposta texto={'a\nb\n\n- um\n1. dois\n\n<i>x</i>'} />,
    );
    expect(html).toContain('<p>a<br/>b</p>');
    expect(html).toContain('<ul class="flex flex-col gap-1 pl-5 list-disc"><li>um</li></ul>');
    expect(html).toContain('list-decimal');
    expect(html).toContain('&lt;i&gt;x&lt;/i&gt;');
  });

  it('pontos animados com motion-reduce', () => {
    expect(renderToStaticMarkup(<Pensando texto="Pensando…" />)).toContain(
      'motion-reduce:animate-none',
    );
  });
});
