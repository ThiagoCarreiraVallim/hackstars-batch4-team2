import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { filiais, setores, setoresGestor } from '@/lib/cadastro/__fixtures__/cadastro';
import type { CadastroApi } from '@/lib/cadastro/api';
import { sessaoSimulada } from '@/lib/sessao';

vi.mock('@/lib/cadastro/acoes', () => ({
  cadastrarPessoa: async () => ({ ok: null }),
  cadastrarVeiculo: async () => ({ ok: null }),
}));
const { AbaNovo, KpisBase, ListaRegistro } = await import('./novo');

const resumo = {
  condutoresTotal: 120,
  ativos: 100,
  inativos: 20,
  ativosSemCelular: 12,
  ativosSemCelularPct: 12,
  ativosCnhVencida: 3,
  unidades: 6,
  atualizadoEm: '2026-11-28T12:00:00Z',
};

function api(falhar = false) {
  return {
    resumo: vi.fn(async () => {
      if (falhar) throw new Error('x');
      return resumo;
    }),
    filiais: vi.fn(async () => filiais),
    setores: vi.fn(async () => setores),
    setoresGestor: vi.fn(async () => setoresGestor),
    veiculosOpcoes: vi.fn(async () => []),
    condutoresOpcoes: vi.fn(async () => []),
    registro: vi.fn(async () => [
      { ocorridoEm: '2026-11-29T12:00:00Z', texto: 'Veículo ABC1D23 cadastrado por Ana' },
    ]),
  } as unknown as CadastroApi & { registro: ReturnType<typeof vi.fn> };
}

describe('aba Novo cadastro', () => {
  it('KPIs da base importada com os rodapés', () => {
    const html = renderToStaticMarkup(<KpisBase resumo={resumo} />);
    expect(html).toContain('Base de condutores importada');
    expect(html).toContain('100 ativos · 20 inativos');
    expect(html).toContain('12% não conseguem entrar nem usar o WhatsApp');
    expect(html).toContain('não deveriam dirigir');
    expect(html).toContain('com condutores no arquivo');
    expect(html).toContain('CPF e número da CNH não aparecem aqui.');
  });

  it('registro vazio', () => {
    expect(renderToStaticMarkup(<ListaRegistro eventos={[]} />)).toContain(
      'Nada registrado ainda.',
    );
  });

  it('gestão de frota vê formulários e registro; gestor de filial, sem registro', async () => {
    const a = api();
    const frota = renderToStaticMarkup(
      await AbaNovo({ sessao: sessaoSimulada('gestao_frota', {}), api: a }),
    );
    expect(frota).toContain('Nova pessoa');
    expect(frota).toContain('Novo veículo');
    expect(frota).toContain('Veículo ABC1D23 cadastrado por Ana');
    const b = api();
    const gestor = renderToStaticMarkup(
      await AbaNovo({ sessao: sessaoSimulada('gestor_filial', {}), api: b }),
    );
    expect(gestor).not.toContain('Registro de acessos e mudanças');
    expect(b.registro).not.toHaveBeenCalled();
    expect(gestor).toContain('da sua filial');
  });

  it('erro ao carregar', async () => {
    const html = renderToStaticMarkup(
      await AbaNovo({ sessao: sessaoSimulada('gestao_frota', {}), api: api(true) }),
    );
    expect(html).toContain('Não foi possível carregar. Tente de novo.');
  });
});
