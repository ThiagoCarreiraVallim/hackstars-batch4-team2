import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA, documento, veiculo } from '@/lib/campo/__fixtures__/campo';
import type { Cadastro } from '@/lib/campo/cadastro';
import { montarCrlv } from '@/lib/campo/crlv';
import { CardCadastro } from './card-cadastro';

const base: Cadastro = {
  nome: 'Ana Teste Exemplo',
  departamento: 'Serviços',
  filial: 'Cidade Teste',
  cpf: '***.456.789-**',
  cnh: '*******8901',
  cnhValidade: '03/2026',
  seloCnh: { rotulo: 'Cadastrada', tom: 'ok' },
  telefones: [{ id: 't', mascarado: '(65) •••••-0001', principal: true }],
  veiculos: ['TST-1A23 · Picape Teste'],
  crlv: montarCrlv([documento()], veiculo, AGORA),
  simulado: true,
};

describe('CardCadastro', () => {
  it('tudo mascarado, com selo da CNH, veículo e CRLV', () => {
    const html = renderToStaticMarkup(<CardCadastro cadastro={base} />);
    expect(html).toContain('Cadastro único');
    expect(html).toContain('Ana Teste Exemplo');
    expect(html).toContain('Serviços · Filial Cidade Teste');
    expect(html).toContain('(65) •••••-0001');
    expect(html).toContain('principal');
    expect(html).toContain('***.456.789-**');
    expect(html).toContain('*******8901');
    expect(html).toContain('válida até 03/2026');
    expect(html).toContain('Cadastrada');
    expect(html).toContain('TST-1A23 · Picape Teste');
    expect(html).toContain('Ver CRLV');
    expect(html).toContain('Dado pessoal protegido (LGPD)');
    expect(html).toContain('cadastro simulado');
  });

  it('sem telefones, sem veículo e sem CRLV', () => {
    const html = renderToStaticMarkup(
      <CardCadastro
        cadastro={{
          ...base,
          departamento: null,
          filial: null,
          telefones: [],
          veiculos: [],
          crlv: { liberado: false },
          cnhValidade: null,
          simulado: false,
        }}
      />,
    );
    expect(html).toContain('não informado');
    expect(html).toContain('Nenhum telefone cadastrado');
    expect(html).toContain('nenhum');
    expect(html).toContain('Não disponível');
    expect(
      renderToStaticMarkup(<CardCadastro cadastro={{ ...base, telefones: null }} />),
    ).toContain('Não foi possível carregar os telefones.');
  });
});
