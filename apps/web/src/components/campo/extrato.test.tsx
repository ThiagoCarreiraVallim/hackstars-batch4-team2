import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { abastecimento } from '@/lib/campo/__fixtures__/campo';
import type { Extrato } from '@/lib/campo/abastecimentos';
import { CardExtrato, CardUltimoAbastecimento } from './extrato';

const extrato = (extra: Partial<Extrato> = {}): Extrato => ({
  itens: [abastecimento(2), abastecimento(1)],
  pagina: 1,
  temMais: false,
  ...extra,
});

const recusado = abastecimento(3, {
  status: 'recusado',
  codigo_bloqueio: 'capacidade_tanque',
  mensagem_prime: 'Capacidade do Tanque Exc',
});

describe('CardUltimoAbastecimento', () => {
  it('mostra valor, posto, combustível, litros, R$/L, km e data', () => {
    const h = renderToStaticMarkup(
      <CardUltimoAbastecimento carga={{ ok: true, dado: extrato() }} />,
    );
    expect(h).toContain('Último abastecimento');
    expect(h).toContain('R$ 236,00');
    expect(h).toContain('Posto Teste 2');
    expect(h).toContain('ETANOL COMUM');
    expect(h).toContain('40 L');
    expect(h).toContain('R$ 5,90');
    expect(h).toContain('84.200 km');
    expect(h).toContain('22/11 09:00');
    expect(h).toContain('Lançado pelo posto');
  });

  it('recusado mostra o motivo real e a mensagem do Prime', () => {
    const h = renderToStaticMarkup(
      <CardUltimoAbastecimento carga={{ ok: true, dado: extrato({ itens: [recusado] }) }} />,
    );
    expect(h).toContain('Recusado');
    expect(h).toContain('Capacidade do tanque excedida');
    expect(h).toContain('Prime: Capacidade do Tanque Exc');
  });

  it('sem preço por litro nem km mostra traço', () => {
    const a = abastecimento(1, { preco_litro: null, litros: 0, km: null });
    const h = renderToStaticMarkup(
      <CardUltimoAbastecimento carga={{ ok: true, dado: extrato({ itens: [a] }) }} />,
    );
    expect(h.match(/—/g)).toHaveLength(2);
  });

  it('vazio e erro', () => {
    expect(
      renderToStaticMarkup(
        <CardUltimoAbastecimento carga={{ ok: true, dado: extrato({ itens: [] }) }} />,
      ),
    ).toContain('Nenhum abastecimento ainda.');
    expect(
      renderToStaticMarkup(<CardUltimoAbastecimento carga={{ ok: false, proibido: false }} />),
    ).toContain('Não foi possível carregar o último abastecimento. Tente de novo.');
  });
});

describe('CardExtrato', () => {
  it('lista com placa, texto de consulta e selos', () => {
    const h = renderToStaticMarkup(
      <CardExtrato
        carga={{ ok: true, dado: extrato({ itens: [recusado, abastecimento(1)] }) }}
        placa="TST1A23"
      />,
    );
    expect(h).toContain('Extrato de abastecimentos · TST-1A23');
    expect(h).toContain('O frentista lança e o sistema envia para cá. Você só consulta.');
    expect(h).toContain('Posto Teste 3');
    expect(h).toContain('Capacidade do tanque excedida');
    expect(h).not.toContain('Prime: Capacidade');
    expect(h).toContain('Lançado pelo posto');
    expect(h).not.toContain('Carregar mais');
  });

  it('página cheia oferece "Carregar mais" para a próxima página', () => {
    const h = renderToStaticMarkup(
      <CardExtrato
        carga={{ ok: true, dado: extrato({ temMais: true, pagina: 2 }) }}
        placa="TST1A23"
      />,
    );
    expect(h).toMatch(/<a[^>]*href="\/campo\/postos\?pagina=3"[^>]*>Carregar mais<\/a>/);
  });

  it('vazio, erro e sem permissão', () => {
    expect(
      renderToStaticMarkup(
        <CardExtrato carga={{ ok: true, dado: extrato({ itens: [] }) }} placa="TST1A23" />,
      ),
    ).toContain('Nenhum abastecimento ainda.');
    expect(
      renderToStaticMarkup(<CardExtrato carga={{ ok: false, proibido: false }} placa="TST1A23" />),
    ).toContain('Não foi possível carregar o extrato. Tente de novo.');
    expect(
      renderToStaticMarkup(<CardExtrato carga={{ ok: false, proibido: true }} placa="TST1A23" />),
    ).toContain('Seu perfil não pode ver isto.');
  });
});
