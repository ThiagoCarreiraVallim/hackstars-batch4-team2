import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acoes-sessao', () => ({ sair: vi.fn() }));
vi.mock('./troca-veiculo', () => ({
  TrocaVeiculo: ({ atual }: { atual: string }) => <span>troca:{atual}</span>,
}));
const { CabecalhoCampo } = await import('./cabecalho-campo');

describe('CabecalhoCampo', () => {
  it('marcas, Sair, saudação, perfil, filial, departamento e hora', () => {
    const html = renderToStaticMarkup(
      <CabecalhoCampo
        primeiroNome="Ana"
        filial="Cidade Teste"
        departamento="Serviços"
        hora="07:42"
      />,
    );
    expect(html).toContain('frotai-icone.png');
    expect(html).toContain('cliente-amazonia.png');
    expect(html).toContain('Sair');
    expect(html).toContain('Olá, Ana');
    expect(html).toContain('Condutor');
    expect(html).toContain('Filial Cidade Teste');
    expect(html).toContain('Serviços · 07:42');
    expect(html).toContain('bg-sidebar');
    expect(html).not.toContain('troca:');
  });

  it('bloqueado fica vermelho escuro; troca de veículo com 2+', () => {
    const html = renderToStaticMarkup(
      <CabecalhoCampo
        primeiroNome="Ana"
        hora="07:42"
        bloqueado
        veiculos={[
          { id: 'a', rotulo: 'A' },
          { id: 'b', rotulo: 'B' },
        ]}
        veiculoAtual="a"
      />,
    );
    expect(html).toContain('bg-[#7F1D1D]');
    expect(html).toContain('troca:a');
  });

  it('sem contexto mostra só as marcas e o Sair', () => {
    const html = renderToStaticMarkup(<CabecalhoCampo hora="07:42" />);
    expect(html).not.toContain('Olá');
    expect(html).toContain('Sair');
  });
});
