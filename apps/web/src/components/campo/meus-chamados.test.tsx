import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/campo/api';
import { AGORA, CONDUTOR_ID, apiFalsa, chamado } from '@/lib/campo/__fixtures__/campo';
import { ListaMeusChamados, MeusChamados } from './meus-chamados';

const render = (lista: Parameters<typeof ListaMeusChamados>[0]['chamados']) =>
  renderToStaticMarkup(<ListaMeusChamados chamados={lista} agora={AGORA} />);

describe('ListaMeusChamados', () => {
  it('mostra o vazio', () => {
    expect(render([])).toContain('Nenhum chamado ainda.');
  });

  it('ordena do mais novo e mostra status, prazo, responsável e evidências', () => {
    const html = render([
      chamado(1, { simulado: false }),
      chamado(3, {
        status: 'em_tratamento',
        categoria: 'Freio',
        descricao: 'Freio rangendo',
        responsavel: 'Oficina interna',
        sla_horas: 30,
        evidencias: [{}, {}],
        simulado: false,
      }),
    ]);
    expect(html.indexOf('Freio · Freio rangendo')).toBeLessThan(
      html.indexOf('Pneu · Pneu dianteiro murcho'),
    );
    expect(html).toContain('Em tratamento');
    expect(html).toContain('Responsável: Oficina interna · prazo 2 dia(s)');
    expect(html).toContain('Evidências: 2');
    expect(html).toContain('Aguardando validação');
    expect(html).toContain('Responsável: a definir · prazo 3 dia(s)');
    expect(html).toContain('Evidências: 1');
    expect(html).not.toContain('simulados');
  });

  it('mapeia os status atuais e os do C5', () => {
    const casos: [string, string, string][] = [
      ['novo', 'Aguardando validação', 'atencao'],
      ['aguardando', 'Aguardando validação', 'atencao'],
      ['em_andamento', 'Em tratamento', 'info'],
      ['resolvido', 'Resolvido', 'ok'],
      ['cancelado', 'Cancelado', 'neutro'],
    ];
    for (const [status, rotulo, tom] of casos) {
      const html = render([chamado(1, { status })]);
      expect(html).toContain(`data-variant="${tom}"`);
      expect(html).toContain(rotulo);
    }
  });

  it('marca Atrasado só quando passou do prazo e não terminou', () => {
    expect(render([chamado(1)])).toContain('Atrasado'); // 21/11 + 72 h < 26/11
    expect(render([chamado(1, { status: 'resolvido' })])).not.toContain('Atrasado');
    expect(render([chamado(1, { sla_horas: 240 })])).not.toContain('Atrasado');
  });

  it('histórico da API ou abertura + status, e aviso de simulado', () => {
    const sem = render([chamado(1)]);
    expect(sem).toContain('<summary');
    expect(sem).toContain('Histórico');
    expect(sem).toContain('Aberto em 21/11 08:00');
    expect(sem).toContain('protótipo · dados simulados');
    const com = render([
      chamado(1, {
        historico: [{ em: '2025-11-22T15:00:00Z', texto: 'Encaminhado à borracharia' }],
      }),
    ]);
    expect(com).toContain('22/11 11:00 · Encaminhado à borracharia');
    expect(com).not.toContain('Aberto em');
  });
});

describe('MeusChamados', () => {
  it('busca pelo condutor da sessão', async () => {
    const chamados = vi.fn(async () => [chamado(2)]);
    const html = renderToStaticMarkup(
      await MeusChamados({ api: apiFalsa({ chamados }), condutorId: CONDUTOR_ID, agora: AGORA }),
    );
    expect(chamados).toHaveBeenCalledWith(CONDUTOR_ID);
    expect(html).toContain('Meus chamados');
  });

  it('mostra o erro do card se a API falhar', async () => {
    const falha = apiFalsa({
      chamados: async () => {
        throw new ApiError(500, 'x');
      },
    });
    const html = renderToStaticMarkup(await MeusChamados({ api: falha, condutorId: CONDUTOR_ID }));
    expect(html).toContain('Não foi possível carregar seus chamados. Tente de novo.');
    const proibido = apiFalsa({
      chamados: async () => {
        throw new ApiError(403, 'x');
      },
    });
    expect(
      renderToStaticMarkup(await MeusChamados({ api: proibido, condutorId: CONDUTOR_ID })),
    ).toContain('Seu perfil não pode ver isto.');
  });
});
