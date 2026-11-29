import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  filial,
  resultadoPessoas,
  resultadoSemValidas,
} from '@/lib/importacao-api/__fixtures__/respostas';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/acoes-importacao', () => ({
  validarImportacao: vi.fn(),
  aplicarImportacao: vi.fn(),
}));

const { FluxoImportacao, rotuloFilial } = await import('./fluxo-importacao');

const empresas = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    codigo: 'amazonia',
    nome: 'Empresa Teste',
    filiais: 1,
    veiculos: 1,
    simulado: true,
  },
];
const render = (props: Partial<Parameters<typeof FluxoImportacao>[0]> = {}) =>
  renderToStaticMarkup(
    <FluxoImportacao empresas={empresas} filiais={[filial]} anoAtual={2026} {...props} />,
  );
const botaoValidar = (html: string) =>
  /<button[^>]*type="submit"[^>]*>[^<]*<\/button>/.exec(html)?.[0] ?? '';

describe('FluxoImportacao', () => {
  it('custo operacional: arquivo .xlsx, ano, filial e "os valores são"; Validar sem arquivo desabilitado', () => {
    const html = render();
    expect(html).toContain('Custo operacional');
    expect(html).toContain('accept=".xlsx"');
    expect(html).toContain('value="2026"');
    expect(html).toContain('Filial (unidade)');
    expect(html).toContain('Os valores são');
    expect(html).toContain('Previstos');
    expect(botaoValidar(html)).toContain('disabled=""');
    expect(html).toContain('Validar');
    expect(html).not.toContain('role="alert"');
  });

  it('pessoas: empresa e aviso de pseudonimização; unidades aceita .csv', () => {
    const pessoas = render({ inicial: { fonte: 'planilha_pessoas' } });
    expect(pessoas).toContain('Empresa');
    expect(pessoas).toContain('pseudonimizados no servidor');
    expect(pessoas).not.toContain('Os valores são');
    const unidades = render({ inicial: { fonte: 'planilha_unidades' } });
    expect(unidades).toContain('accept=".xlsx,.csv"');
  });

  it('carregando: mostra o status de validação', () => {
    const html = render({ inicial: { pendente: true } });
    expect(html).toContain('role="status"');
    expect(html).toContain('Validando…');
  });

  it('erro da API aparece como alerta com a mensagem da API', () => {
    const msg =
      'Importação de pessoas desligada: configure a chave de pseudonimização no servidor.';
    const html = render({ inicial: { fonte: 'planilha_pessoas', erro: msg } });
    expect(html).toContain('role="alert"');
    expect(html).toContain(msg);
  });

  it('com prévia: mostra a prévia e o Aplicar (desabilitado sem válidas)', () => {
    const com = render({ inicial: { fonte: 'planilha_pessoas', resultado: resultadoPessoas } });
    expect(com).toContain('Aplicar 1 linha válida');
    expect(com).toContain('pseudonimizado');
    const sem = render({ inicial: { fonte: 'planilha_pessoas', resultado: resultadoSemValidas } });
    expect(/<button[^>]*disabled=""[^>]*>Aplicar/.test(sem)).toBe(true);
  });

  it('rótulo da filial com a unidade do Prime quando difere do nome', () => {
    expect(rotuloFilial(filial)).toBe('X01 - SERVICOS');
    expect(rotuloFilial({ ...filial, nome: 'Sede' })).toBe('Sede (X01 - SERVICOS)');
    expect(rotuloFilial({ ...filial, unidadePrime: null })).toBe('X01 - SERVICOS');
  });
});
