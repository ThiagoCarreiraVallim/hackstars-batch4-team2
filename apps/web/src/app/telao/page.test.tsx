// Estados do telão: sem permissão, carregando e com dados da API (#91).
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const exigirEscopo = vi.fn();
const carregarTelao = vi.fn();
vi.mock('@/lib/permissao', () => ({ exigirEscopo }));
vi.mock('@/lib/metas/cliente', () => ({ obterIndicadoresApi: () => ({}) }));
vi.mock('@/lib/telao', async (original) => ({
  ...(await original<object>()),
  carregarTelao,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const { default: TelaoPage } = await import('./page');
const { default: Carregando } = await import('./loading');

const erro = { ok: false, erro: 'API fora.' };

describe('página do telão', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: true });
  });

  it('carregando', () => {
    expect(renderToStaticMarkup(<Carregando />)).toContain('Carregando o telão');
  });

  it('sem permissão: aviso e nenhuma chamada à API', async () => {
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: false });
    expect(renderToStaticMarkup(await TelaoPage())).toContain(
      'Seu perfil não vê os indicadores do telão.',
    );
    expect(carregarTelao).not.toHaveBeenCalled();
  });

  it('erro em todos os blocos: avisos na tela, sem quebrar', async () => {
    carregarTelao.mockResolvedValue({
      atualizadoEm: new Date('2026-11-30T15:00:00Z'),
      painel: erro,
      checklists: erro,
      chamados: erro,
      gastos: erro,
    });
    const html = renderToStaticMarkup(await TelaoPage());
    expect(html).toContain('telão da operação');
    expect(html).toContain('Não foi possível carregar: API fora.');
    expect(html).toContain('atualiza sozinho a cada 1 min');
    expect(html).not.toContain('simulado');
  });
});
