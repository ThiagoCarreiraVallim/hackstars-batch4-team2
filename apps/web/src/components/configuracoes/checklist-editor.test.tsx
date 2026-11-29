import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MODELO_API, VERSOES_API, modelo } from '@/lib/configuracoes/__fixtures__/respostas';
import { versaoChecklistSchema } from '@/lib/configuracoes/api';
import { ChecklistEditor } from './checklist-editor';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

describe('ChecklistEditor', () => {
  it('versão, fotos (painel travado), perguntas por bloco e "Nova pergunta"', () => {
    const html = renderToStaticMarkup(
      <ChecklistEditor
        modelo={modelo()}
        versoes={VERSOES_API.map((v) => versaoChecklistSchema.parse(v))}
        acao={vi.fn()}
      />,
    );
    expect(html).toContain('Versão 3 · alterada por carga inicial em 20/11/2026 11:30');
    expect(html).toContain('Ver versões anteriores');
    for (const f of MODELO_API.fotos) expect(html).toContain(f.rotulo);
    expect(html).toContain('sempre ligada: a IA lê o hodômetro desta foto');
    expect(html).toContain('Perguntas da semana');
    expect(html).toContain('Algum barulho ou defeito?');
    expect(html).toContain('abre chamado');
    expect(html).toContain('É problema quando a resposta é');
    expect(html).toContain('Categoria do chamado');
    expect(html).toContain('Luzes e sinais');
    expect(html).toContain('2 de 2 ligadas');
    expect(html).toContain('Nova pergunta (Sim/Não)');
    expect(html).toContain('Adicionar');
    // sem mudança no rascunho, nada a salvar
    expect(html).toContain('Nenhuma mudança no rascunho.');
    expect(html).toContain('Salvar nova versão');
    expect(html).not.toContain('role="alert"');
  });
});
