import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/departamentos/acoes', () => ({ definirSetoresAcao: vi.fn() }));

const { SetoresGestores } = await import('./setores-gestores');

const opcoes = [
  { id: 'd1', nome: 'Serviços' },
  { id: 'd2', nome: 'Peças' },
];
const gestor = (extra = {}) => ({
  usuarioId: 'u1',
  logtoId: 'sub-1',
  nome: 'Gestor Simulado',
  filial: { id: 'f1', nome: 'Sinop' },
  departamentos: [{ id: 'd1', nome: 'Serviços', ativo: true }],
  ...extra,
});

describe('SetoresGestores', () => {
  it('linha por gestor com filial, setores marcados e Salvar; rodapé explica', () => {
    const html = renderToStaticMarkup(
      <SetoresGestores gestores={[gestor()]} departamentos={opcoes} />,
    );
    expect(html).toContain('Gestor Simulado');
    expect(html).toContain('Sinop');
    expect(html).toContain('Peças');
    expect(html).toContain('Salvar');
    expect(html).not.toContain('Sem setores');
    expect(html).toContain(
      'O gestor só vê veículos, pessoas, gastos e metas dos setores marcados.',
    );
  });

  it('gestor sem setor: aviso de filial inteira; setor descontinuado marcado aparece', () => {
    const html = renderToStaticMarkup(
      <SetoresGestores
        gestores={[
          gestor({ departamentos: [], filial: null }),
          gestor({
            usuarioId: 'u2',
            departamentos: [{ id: 'd9', nome: 'Antigo', ativo: false }],
          }),
        ]}
        departamentos={opcoes}
      />,
    );
    expect(html).toContain('Sem setores: vê a filial inteira');
    expect(html).toContain('Sem filial');
    expect(html).toContain('Antigo (descontinuado)');
  });

  it('sem gestores: estado vazio', () => {
    expect(
      renderToStaticMarkup(<SetoresGestores gestores={[]} departamentos={opcoes} />),
    ).toContain('Nenhum gestor de departamento ainda.');
  });
});
