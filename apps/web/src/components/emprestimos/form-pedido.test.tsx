import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { IDS, VEICULOS_JSON } from '@/lib/emprestimos/__fixtures__/emprestimos';

vi.mock('@/lib/emprestimos/acoes', () => ({ pedirEmprestimoAcao: vi.fn() }));

const { FormPedido } = await import('./form-pedido');

describe('FormPedido', () => {
  it('cascata, texto de apoio, departamento travado com um setor e botão de enviar', () => {
    const html = renderToStaticMarkup(
      <FormPedido
        veiculos={VEICULOS_JSON}
        setores={[{ id: IDS.servicos, nome: 'Serviços' }]}
        equipes={{ [IDS.servicos]: [{ id: IDS.carlos, nome: 'Carlos Dias' }] }}
      />,
    );
    expect(html).toContain('Pedir um veículo emprestado');
    expect(html).toContain('O Gestor de Frota autoriza.');
    expect(html).toContain('Filial do veículo');
    expect(html).toContain('Setor que vai emprestar');
    expect(html).toContain('Quem vai usar');
    expect(html).toContain('Por quantos dias (1 a 365)');
    expect(html).toContain('value="Serviços"');
    expect(html).toContain('Ex.: atendimento em campo, veículo do setor em manutenção');
    expect(html).toContain('Enviar pedido');
  });

  it('com mais de um setor, "Para o departamento" vira select', () => {
    const html = renderToStaticMarkup(
      <FormPedido
        veiculos={[]}
        setores={[
          { id: 'a', nome: 'A' },
          { id: 'b', nome: 'B' },
        ]}
        equipes={{}}
      />,
    );
    expect(html).toContain('Escolha o departamento');
    expect(html).not.toContain('value="A"');
  });
});
