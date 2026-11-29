import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  MODELO,
  REGRA_FILIAL,
  REGRA_GERAL,
  SUBUNIDADES,
  TANQUES,
} from '@/lib/configuracoes/__fixtures__/respostas';
import {
  modeloChecklistSchema,
  regraSchema,
  subunidadeSchema,
  tanqueSchema,
} from '@/lib/configuracoes/api';

vi.mock('@/lib/configuracoes/acoes', () => ({
  acaoSalvarRegras: vi.fn(),
  acaoSalvarTanques: vi.fn(),
  acaoCadastrarSubunidade: vi.fn(),
}));

const { PARAMETROS_SEMANAL, SecaoChecklist, SecaoRegras, SecaoSubunidades } =
  await import('./secoes');

const geral = regraSchema.parse(REGRA_GERAL);
const tanques = TANQUES.map((t) => tanqueSchema.parse(t));

describe('SecaoRegras', () => {
  it('formulário com os valores da regra geral, id oculto e regras específicas', () => {
    const html = renderToStaticMarkup(
      <SecaoRegras dados={{ geral, especificas: [regraSchema.parse(REGRA_FILIAL)], tanques }} />,
    );
    expect(html).toContain('versão 4');
    expect(html).toContain(`name="id" value="${REGRA_GERAL.id}"`);
    expect(html).toContain('value="05:00"');
    expect(html).toContain('inputMode="decimal" name="gasolinaMin" value="9"');
    expect(html).toContain('inputMode="decimal" name="etanolMin" value=""');
    expect(html).toContain('Regras por filial ou veículo');
    expect(html).toContain('06:00 às 21:00');
    expect(html).toContain(`name="tanque:${TANQUES[0]!.id}"`);
    expect(html).toContain('12 veículos');
    expect(html).not.toContain('simulado');
  });

  it('vazio: sem regra geral oferece criar com o padrão; sem tanques mostra aviso', () => {
    const html = renderToStaticMarkup(
      <SecaoRegras dados={{ geral: null, especificas: [], tanques: [] }} />,
    );
    expect(html).toContain('Ainda não há regra geral ativa');
    expect(html).toContain('Criar regra geral');
    expect(html).not.toContain('name="id"');
    expect(html).toContain('Nenhum modelo com tanque cadastrado.');
    expect(html).not.toContain('Regras por filial ou veículo');
  });
});

describe('SecaoChecklist', () => {
  it('prazos do C2 e o modelo vigente em ordem', () => {
    const html = renderToStaticMarkup(
      <SecaoChecklist modelo={modeloChecklistSchema.parse(MODELO)} />,
    );
    expect(PARAMETROS_SEMANAL[0]!.valor).toBe('toda sexta às 17h (horário de Cuiabá)');
    expect(html).toContain('aprovada sozinha em 10 min');
    expect(html).toContain('Modelo vigente · Checklist semanal');
    expect(html.indexOf('Frente')).toBeLessThan(html.indexOf('Traseira'));
    expect(html).toContain('abre chamado de mecanica');
    expect(html).toContain('problema quando “Não”');
  });

  it('sem modelo ativo: estado vazio', () => {
    expect(renderToStaticMarkup(<SecaoChecklist modelo={null} />)).toContain(
      'Nenhum modelo de checklist ativo.',
    );
  });
});

describe('SecaoSubunidades', () => {
  it('lista, abas por tipo e formulário', () => {
    const html = renderToStaticMarkup(
      <SecaoSubunidades
        tipo="centro_custo"
        subunidades={SUBUNIDADES.map((s) => subunidadeSchema.parse(s))}
      />,
    );
    expect(html).toContain('cc_srv');
    expect(html).toContain('inativa');
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('href="/departamentos"');
    expect(html).toContain('Cadastrar');
  });

  it('vazio', () => {
    expect(renderToStaticMarkup(<SecaoSubunidades tipo="regional" subunidades={[]} />)).toContain(
      'Nenhum regional cadastrado.',
    );
  });
});
