import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/departamentos/acoes', () => ({
  alterarSituacaoDepartamentoAcao: vi.fn(),
  criarDepartamentoAcao: vi.fn(),
  renomearDepartamentoAcao: vi.fn(),
}));

const { TabelaDepartamentos, emUso } = await import('./tabela-departamentos');

const deptos = [
  { id: 'd1', codigo: 'servicos', nome: 'Serviços', ativo: true, pessoas: 3, veiculos: 12 },
  { id: 'd2', codigo: 'antigo', nome: 'Antigo', ativo: false, pessoas: 0, veiculos: 0 },
];

describe('TabelaDepartamentos', () => {
  it('nome editável, contagens, situação e ação por linha, e a linha de adicionar', () => {
    const html = renderToStaticMarkup(<TabelaDepartamentos departamentos={deptos} />);
    expect(html).toContain('value="Serviços"');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('>12<');
    expect(html).toContain('Ativo');
    expect(html).toContain('Descontinuado');
    expect(html).toContain('Descontinuar');
    expect(html).toContain('Reativar');
    expect(html).toContain('placeholder="Novo departamento"');
    expect(html).toContain('Adicionar');
  });

  it('em uso = tem pessoa ou veículo', () => {
    expect(emUso(deptos[0]!)).toBe(true);
    expect(emUso(deptos[1]!)).toBe(false);
  });
});
