import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { filiais, setores, veiculo } from '@/lib/cadastro/__fixtures__/cadastro';

vi.mock('@/lib/cadastro/acoes', () => ({}));
const { FormVeiculo, LOCADORAS } = await import('./form-veiculo');

const acao = async () => ({ ok: null });

describe('FormVeiculo', () => {
  it('novo veículo: condutor da filial, cota e CRLV desligado', () => {
    const html = renderToStaticMarkup(
      <FormVeiculo
        modo="criar"
        acao={acao}
        filiais={filiais}
        setores={setores}
        condutores={[{ id: 'c1', nome: 'João Simulado', filialId: filiais[0]!.id }]}
      />,
    );
    expect(html).toContain('placeholder="ABC-1D23"');
    expect(html).toContain('João Simulado');
    expect(html).toContain('Cota de combustível do veículo (L/mês)');
    expect(html).toContain('Disponibilizar o CRLV para o condutor');
    expect(html).not.toContain('Validade do CRLV');
    expect(html).not.toContain('Locadora');
    expect(html).toContain('Cadastrar veículo');
  });

  it('correção de locado: locadora e validade do CRLV preenchidas', () => {
    const html = renderToStaticMarkup(
      <FormVeiculo
        modo="corrigir"
        acao={acao}
        filiais={filiais}
        setores={setores}
        inicial={veiculo}
      />,
    );
    expect(html).toContain('Locadora');
    expect(html).toMatch(/<option value="localiza" selected="">/);
    expect(html).toContain('value="10/2027"');
    expect(html).not.toContain('Cota de combustível');
    expect(LOCADORAS.map((l) => l.valor)).toContain('locacao_americas');
  });
});
