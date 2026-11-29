import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  REGRA_FILIAL,
  REGRA_GERAL,
  SUBUNIDADES,
  TANQUES,
  modelo,
  tanqueVeiculo,
  versoes,
} from '@/lib/configuracoes/__fixtures__/respostas';
import { regraSchema, subunidadeSchema, tanqueSchema } from '@/lib/configuracoes/api';
import type { TanquesVeiculos } from '@/lib/configuracoes/tela';

vi.mock('@/lib/configuracoes/acoes', () => ({
  acaoSalvarRegras: vi.fn(),
  acaoSalvarTanques: vi.fn(),
  acaoSalvarTanqueVeiculo: vi.fn(),
  acaoSalvarChecklist: vi.fn(),
  acaoCadastrarSubunidade: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const { PARAMETROS_SEMANAL, SecaoChecklist, SecaoRegras, SecaoSubunidades } =
  await import('./secoes');

const geral = regraSchema.parse(REGRA_GERAL);
const tanques = TANQUES.map((t) => tanqueSchema.parse(t));
const tanquesVeiculos: TanquesVeiculos = {
  itens: [tanqueVeiculo()],
  total: 1,
  pagina: 1,
  paginas: 1,
};
const semVeiculos: TanquesVeiculos = { itens: [], total: 0, pagina: 1, paginas: 1 };

describe('SecaoRegras', () => {
  it('formulário com os valores da regra geral, id oculto e regras específicas', () => {
    const html = renderToStaticMarkup(
      <SecaoRegras
        dados={{ geral, especificas: [regraSchema.parse(REGRA_FILIAL)], tanques, tanquesVeiculos }}
      />,
    );
    expect(html).toContain('Valem para todas as filiais sem regra própria.');
    expect(html).toContain('Versão 4 · alterada por Gestora Teste em 28/11/2026 10:01');
    expect(html).toContain(`name="id" value="${REGRA_GERAL.id}"`);
    expect(html).toContain('value="05:00"');
    expect(html).toContain('inputMode="decimal" name="gasolinaMin" value="9"');
    expect(html).toContain('inputMode="decimal" name="etanolMin" value=""');
    expect(html).toContain('Regras por filial ou veículo');
    expect(html).toContain('06:00 às 21:00');
    expect(html).toContain(`name="tanque:${TANQUES[0]!.id}"`);
    expect(html).toContain('12 veículos');
    expect(html).toContain('Capacidade do tanque por veículo');
    expect(html).toContain('TST-1A23');
    expect(html).not.toContain('simulado');
  });

  it('vazio: sem regra geral oferece criar com o padrão; sem tanques mostra aviso', () => {
    const html = renderToStaticMarkup(
      <SecaoRegras
        dados={{ geral: null, especificas: [], tanques: [], tanquesVeiculos: semVeiculos }}
      />,
    );
    expect(html).toContain('Ainda não há regra geral ativa');
    expect(html).toContain('Criar regra geral');
    expect(html).not.toContain('name="id"');
    expect(html).toContain('Nenhum modelo com tanque cadastrado.');
    expect(html).not.toContain('Regras por filial ou veículo');
    expect(html).toContain('Sem veículos no escopo.');
  });
});

describe('SecaoChecklist', () => {
  it('editor do modelo vigente e os prazos do C2', () => {
    const html = renderToStaticMarkup(<SecaoChecklist modelo={modelo()} versoes={versoes()} />);
    expect(PARAMETROS_SEMANAL[0]!.valor).toBe('toda sexta às 17h (horário de Cuiabá)');
    expect(html).toContain('aprovada sozinha em 10 min');
    expect(html).toContain('Checklist semanal (padrão do grupo)');
    expect(html).toContain('Só o Gestor de Frota muda o checklist.');
    expect(html.indexOf('Frente')).toBeLessThan(html.indexOf('Traseira'));
    expect(html).toContain('Salvar nova versão');
  });

  it('sem modelo ativo: estado vazio', () => {
    expect(renderToStaticMarkup(<SecaoChecklist modelo={null} versoes={[]} />)).toContain(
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
