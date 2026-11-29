import { renderToStaticMarkup } from 'react-dom/server';
import type * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/campo/acoes-passagem', () => ({ acaoPassagem: vi.fn() }));
const estado = vi.hoisted(() => ({ atual: { ok: null } as Record<string, unknown> }));
vi.mock('react', async (original) => ({
  ...(await original<typeof React>()),
  useActionState: () => [estado.atual, vi.fn(), false],
}));

import { candidato, type DadosPassagem } from '@/lib/campo/passagem';
import { FormPassagem } from './form-passagem';

const dados: DadosPassagem = {
  veiculo: { id: 'v1', placa: 'TST1A23', descricao: 'Picape', kmAtual: 18_000 },
  posse: null,
  candidatos: [
    candidato({
      pessoaId: 'c2',
      nome: 'Outro Teste',
      principal: false,
      cnhSituacao: 'valida',
      cnhValidade: '2029-08-15',
    }),
    candidato({
      pessoaId: 'c3',
      nome: 'Vencido Teste',
      principal: false,
      cnhSituacao: 'vencida',
      cnhValidade: null,
    }),
  ],
};
const render = (modo: 'peguei' | 'devolvi' | 'passar', d = dados) =>
  renderToStaticMarkup(<FormPassagem modo={modo} dados={d} chave="k1" meuNome="Eu Teste" />);

describe('FormPassagem', () => {
  afterEach(() => {
    estado.atual = { ok: null };
  });

  it('peguei: km atual, combustível, itinerário e finalidade', () => {
    const html = render('peguei');
    expect(html).toContain('name="modo" value="peguei"');
    expect(html).toContain('name="chave" value="k1"');
    expect(html).toContain('value="18000"');
    expect(html).toContain('Reserva');
    expect(html).toContain('Cheio');
    expect(html).toContain('Para onde vai?');
    expect(html).not.toContain('Quem vai receber');
  });

  it('devolvi: declaração; passar: candidatos (vencida desabilitada) e duas confirmações', () => {
    expect(render('devolvi')).toContain('Devolvi o veículo nas mesmas condições da vistoria.');
    const passar = render('passar');
    expect(passar).toContain('Quem vai receber o veículo?');
    expect(passar).toContain('Outro Teste');
    expect(passar).toMatch(/disabled=""[^>]*value="c3"/);
    expect(passar).toContain('Não pode dirigir');
    expect(passar).toContain('Eu, Eu Teste, entrego o veículo agora.');
    const sozinho = render('passar', { ...dados, candidatos: [] });
    expect(sozinho).toContain('Ninguém mais está vinculado a este veículo.');
  });

  it('mostra erros por campo e a mensagem; depois de gravar, o resultado', () => {
    estado.atual = {
      ok: false,
      mensagem: 'Confira os campos marcados.',
      erros: { km: 'Informe o hodômetro.', para: 'Escolha' },
    };
    const erro = render('passar');
    expect(erro).toContain('Informe o hodômetro.');
    expect(erro).toContain('Escolha');
    expect(erro).toContain('role="alert"');
    estado.atual = { ok: true, mensagem: 'Pronto: seu período de uso do TST-1A23 começou agora.' };
    const feito = render('peguei');
    expect(feito).toContain('role="status"');
    expect(feito).toContain('começou agora');
    expect(feito).toContain('Voltar ao início');
  });
});
