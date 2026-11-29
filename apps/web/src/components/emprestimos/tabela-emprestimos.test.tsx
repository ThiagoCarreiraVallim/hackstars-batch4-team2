import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { IDS, emprestimo } from '@/lib/emprestimos/__fixtures__/emprestimos';
import { chaveEquipe } from '@/lib/emprestimos/tela';

vi.mock('@/lib/emprestimos/acoes', () => ({
  cancelarEmprestimoAcao: vi.fn(),
  designarEmprestimoAcao: vi.fn(),
  detalheEmprestimoAcao: vi.fn(),
}));

const { TabelaEmprestimos } = await import('./tabela-emprestimos');

describe('TabelaEmprestimos', () => {
  it('colunas, badges e ações conforme acoes_permitidas', () => {
    const html = renderToStaticMarkup(
      <TabelaEmprestimos
        emprestimos={[
          emprestimo({ acoes_permitidas: ['cancelar'] }),
          emprestimo({
            id: 'e2',
            codigo: 'EMP-0002',
            situacao: 'saida_pendente',
            acoes_permitidas: ['designar_saida'],
          }),
          emprestimo({
            id: 'e3',
            codigo: 'EMP-0003',
            situacao: 'emprestado',
            acoes_permitidas: ['pedir_devolucao'],
          }),
          emprestimo({
            id: 'e4',
            codigo: 'EMP-0004',
            situacao: 'devolvido',
            problema_novo: true,
            acoes_permitidas: [],
          }),
        ]}
        equipes={{ [chaveEquipe(IDS.sinop, IDS.comercial)]: [{ id: IDS.joao, nome: 'João Lima' }] }}
      />,
    );
    for (const t of ['Pedido', 'Veículo', 'De → para', 'Quem usa', 'Situação', 'Ações'])
      expect(html).toContain(t);
    expect(html).toContain('Comercial → Serviços');
    expect(html).toContain('3 dias · Atendimento em campo');
    expect(html).toContain('Aguardando autorização');
    expect(html).toContain('Problema novo');
    expect(html).toContain('Indicar para o checklist de saída');
    expect(html).toContain('Devolver veículo');
    expect(html).toContain('Cancelar');
    expect(html).toContain('Detalhes');
    expect(html).toContain('bg-atencao-suave');
    expect(html).toContain('bg-critico-suave');
  });

  it('vazio', () => {
    expect(renderToStaticMarkup(<TabelaEmprestimos emprestimos={[]} equipes={{}} />)).toContain(
      'Nenhum empréstimo ainda.',
    );
  });
});
