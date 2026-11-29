import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { atalhosPeriodo, mesesSelecionaveis } from '@/lib/painel/periodo';
import { AGORA, configTeste, dadosTeste } from '@/lib/visao-personalizada/__fixtures__/dados';
import type { ConfigVisao } from '@/lib/visao-personalizada/config';
import type { ResultadoFonte } from '@/lib/visao-personalizada/fonte';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/lib/visao-personalizada/acoes', () => ({
  salvarVisaoAcao: vi.fn(),
  apagarVisaoAcao: vi.fn(),
  valoresDimensaoAcao: vi.fn(),
}));
const { VisaoPersonalizada } = await import('./visao-personalizada');

let warn: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => warn.mockRestore());

function html(config: ConfigVisao, resultado: ResultadoFonte) {
  return renderToStaticMarkup(
    <VisaoPersonalizada
      config={config}
      resultado={resultado}
      visoes={[]}
      atalhos={atalhosPeriodo(AGORA)}
      meses={mesesSelecionaveis(AGORA)}
    />,
  );
}

describe('VisaoPersonalizada', () => {
  it('período, montar, filtros e resultado com a fixture (aviso de simulado)', () => {
    const c = configTeste();
    const out = html(c, { ok: true, dados: dadosTeste(c) });
    expect(out).toContain('role="search"');
    expect(out).toContain('Montar a visão');
    expect(out).toContain('Filtros');
    expect(out).toContain('Gasto (R$) por Mês e Tipo de gasto');
    expect(out).toContain('Dados simulados: a API de indicadores não respondeu');
    // litros: "Tipo de gasto" some dos filtros; gasto: aparece
    expect(out.match(/Tipo de gasto/g)!.length).toBeGreaterThan(1);
  });

  it('dados que não servem para a configuração: esqueleto até o servidor responder', () => {
    const c = configTeste();
    const out = html({ ...c, colunas: 'frota' }, { ok: true, dados: dadosTeste(c) });
    expect(out).toContain('aria-label="Carregando a visão"');
  });

  it('C3 indisponível e erro', () => {
    const c = configTeste();
    expect(html(c, { ok: false, motivo: 'indisponivel' })).toContain(
      'Os indicadores ainda não estão disponíveis na API.',
    );
    expect(html(c, { ok: false, motivo: 'erro' })).toContain(
      'Não foi possível carregar os indicadores. Tente de novo.',
    );
  });
});
