import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { filial, importacao } from '@/lib/importacao-api/__fixtures__/respostas';
import type { DadosImportacao } from '@/lib/importacao-api/pagina';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/acoes-importacao', () => ({
  validarImportacao: vi.fn(),
  aplicarImportacao: vi.fn(),
  salvarCidadeFilial: vi.fn(),
}));

const { ImportacaoCarregando, SemPermissaoImportacao, TelaImportacao } =
  await import('./tela-importacao');

const dados: DadosImportacao = {
  ultimas: {
    prime: null,
    planilha_orcamento: null,
    planilha_frota: null,
    planilha_pessoas: importacao,
    planilha_unidades: null,
  },
  historico: [importacao],
  empresas: [],
  filiais: [filial],
  erro: null,
  erroEstrutura: null,
};

describe('TelaImportacao', () => {
  it('completa: cartões, fluxo, mapa editável, colunas e histórico', () => {
    const html = renderToStaticMarkup(<TelaImportacao dados={dados} podeEditarMapa />);
    expect(html).toContain('Integrações e importação');
    expect(html).toContain('Fontes de dados');
    expect(html).toContain('Importar arquivo');
    expect(html).toContain('aria-label="Mapa de unidades"');
    expect(html).toContain('Salvar');
    expect(html).toContain('Colunas esperadas');
    expect(html).toContain('Últimas importações');
  });

  it('mapa só leitura para quem não tem veiculos:editar (ex. TI)', () => {
    const html = renderToStaticMarkup(<TelaImportacao dados={dados} podeEditarMapa={false} />);
    expect(html).not.toContain('Salvar');
  });

  it('vazio: nenhuma importação ainda', () => {
    const html = renderToStaticMarkup(
      <TelaImportacao
        dados={{ ...dados, historico: [], ultimas: { ...dados.ultimas, planilha_pessoas: null } }}
        podeEditarMapa
      />,
    );
    expect(html).toContain('Nenhuma importação ainda.');
  });

  it('erro da API: mensagem da API, sem fluxo', () => {
    const html = renderToStaticMarkup(
      <TelaImportacao
        dados={{ ...dados, erro: 'Não foi possível falar com a API. Ela está no ar?' }}
        podeEditarMapa
      />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Ela está no ar?');
    expect(html).not.toContain('Importar arquivo');
    expect(html).toContain('Colunas esperadas');
  });

  it('sem permissão e carregando', () => {
    const sem = renderToStaticMarkup(<SemPermissaoImportacao />);
    expect(sem).toContain('Seu perfil não importa arquivos.');
    expect(sem).not.toContain('Importar arquivo');
    const carregando = renderToStaticMarkup(<ImportacaoCarregando />);
    expect(carregando).toContain('role="status"');
    expect(carregando).toContain('Carregando importações…');
  });
});
