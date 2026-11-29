import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CONVERSA } from '@/lib/assistente/__fixtures__/chat';
import { NOMES_VAZIOS } from '@/lib/assistente/destino';
import { BoasVindas, ChatAssistente } from './chat-assistente';

const base = {
  conversas: [
    {
      id: CONVERSA.id,
      titulo: CONVERSA.titulo,
      criadoEm: CONVERSA.criadoEm,
      atualizadoEm: CONVERSA.atualizadoEm,
    },
  ],
  sugestoes: ['Gasto do mês por unidade', 'Veículos bloqueados hoje'],
  permitidos: ['/painel'],
  nomes: NOMES_VAZIOS,
};

describe('ChatAssistente', () => {
  it('vazio: lista à esquerda, sheet no celular, boas-vindas com sugestões e o campo', () => {
    const html = renderToStaticMarkup(<ChatAssistente {...base} />);
    expect(html).toContain('aria-label="Lista de conversas"');
    expect(html).toContain('hidden w-72');
    expect(html).toContain('aria-label="Abrir as conversas"');
    expect(html).toContain('<h1 class="text-base font-semibold text-ink">Assistente</h1>');
    expect(html).toContain('Nova conversa');
    expect(html).toContain('Como posso ajudar?');
    expect(html).toContain('Veículos bloqueados hoje');
    expect(html).toContain('Pergunte ao assistente');
    expect(html).toContain('atalho Ctrl+K');
  });

  it('com a conversa da URL: título e falas', () => {
    const html = renderToStaticMarkup(<ChatAssistente {...base} conversa={CONVERSA} />);
    expect(html).toContain(CONVERSA.titulo);
    expect(html).toContain('quanto gastamos de diesel?');
    expect(html).toContain('Gasto com diesel');
    expect(html).not.toContain('Como posso ajudar?');
  });

  it('confirmação pendente bloqueia o campo', () => {
    const conversa = {
      ...CONVERSA,
      pendente: {
        tipo: 'confirmacao' as const,
        acoes: [
          { tool_call_id: 'c', ferramenta: 'x', titulo: 'Aprovar', argumentos: {}, resumo: 'r' },
        ],
        texto: 'Confirma?',
      },
    };
    const html = renderToStaticMarkup(<ChatAssistente {...base} conversa={conversa} />);
    expect(html).toContain('Responda a confirmação acima');
    expect(html).toContain('Confirmar');
  });

  it('erro ao abrir a conversa e erro da lista', () => {
    const html = renderToStaticMarkup(
      <ChatAssistente
        {...base}
        erroConversa="Conversa não encontrada."
        erroLista="Não deu para carregar suas conversas agora."
      />,
    );
    expect(html).toContain('Conversa não encontrada.');
    expect(html).toContain('Começar uma nova conversa');
    expect(html).toContain('Não deu para carregar suas conversas agora.');
  });
});

describe('BoasVindas', () => {
  it('sem sugestões, só o convite; desligado durante o envio', () => {
    expect(renderToStaticMarkup(<BoasVindas sugestoes={[]} onEscolher={() => {}} />)).not.toContain(
      'Sugestões',
    );
    expect(
      renderToStaticMarkup(<BoasVindas sugestoes={['a']} onEscolher={() => {}} desligado />),
    ).toContain('disabled=""');
  });
});
