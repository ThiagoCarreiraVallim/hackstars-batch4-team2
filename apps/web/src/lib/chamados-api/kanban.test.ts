import { describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { ApiError, type FiltrosChamados } from './api';
import { chamado } from './__fixtures__/chamado';
import {
  carregarKanban,
  carregarOpcoesFiltro,
  codigoCurto,
  consultasKanban,
  hrefChamados,
  lerFiltrosPagina,
  nomeDaCategoria,
  nomeDoAutor,
  ordenarChamados,
  podeFiltrarChamados,
  podeReabrirChamado,
  seloPrazo,
} from './kanban';

const AGORA = new Date('2026-11-27T12:00:00.000Z');

describe('ordenarChamados', () => {
  it('põe os atrasados primeiro e depois os mais recentes', () => {
    const antigo = chamado({ id: 'antigo', aberto_em: '2026-11-20T12:00:00.000Z' });
    const recente = chamado({ id: 'recente', aberto_em: '2026-11-26T15:00:00.000Z' });
    const atrasadoAntigo = chamado({
      id: 'atrasado-antigo',
      aberto_em: '2026-11-18T12:00:00.000Z',
      prazo_em: '2026-11-19T12:00:00.000Z',
    });
    const atrasadoRecente = chamado({
      id: 'atrasado-recente',
      aberto_em: '2026-11-25T12:00:00.000Z',
      prazo_em: '2026-11-26T12:00:00.000Z',
    });
    const ordem = ordenarChamados([antigo, atrasadoAntigo, recente, atrasadoRecente], AGORA);
    expect(ordem.map((c) => c.id)).toEqual([
      'atrasado-recente',
      'atrasado-antigo',
      'recente',
      'antigo',
    ]);
  });
  it('não altera a lista original', () => {
    const lista = [chamado({ id: 'a' })];
    expect(ordenarChamados(lista, AGORA)).not.toBe(lista);
  });
});

describe('seloPrazo', () => {
  it('Prazo de N dias, vence hoje no último dia e Atrasado depois do prazo', () => {
    const c = chamado();
    expect(seloPrazo(c, AGORA)).toEqual({ texto: 'Prazo de 3 dias', variante: 'neutro' });
    expect(seloPrazo(c, new Date('2026-11-29T10:00:00.000Z'))).toEqual({
      texto: 'Prazo de 3 dias · vence hoje',
      variante: 'atencao',
    });
    expect(seloPrazo(c, new Date('2026-11-29T12:00:01.000Z'))).toEqual({
      texto: 'Atrasado',
      variante: 'critico',
    });
  });
  it('singular para 1 dia e resolvido nunca atrasa', () => {
    expect(seloPrazo(chamado({ prazo_dias: 1 }), AGORA).texto).toBe('Prazo de 1 dia');
    const resolvido = chamado({ etapa: 'resolvido', prazo_em: '2026-11-20T12:00:00.000Z' });
    expect(seloPrazo(resolvido, AGORA).variante).toBe('neutro');
  });
});

describe('rótulos do cartão', () => {
  it('categoria do C5 com fallback no texto original', () => {
    expect(nomeDaCategoria(chamado())).toBe('Pneu');
    expect(nomeDaCategoria(chamado({ categoria_nome: null }))).toBe('pneus');
  });
  it('autor cadastrado ou o aberto_por', () => {
    expect(nomeDoAutor(chamado())).toBe('Fulano Teste');
    expect(nomeDoAutor(chamado({ autor: null, aberto_por: 'Ciclano Teste' }))).toBe(
      'Ciclano Teste',
    );
  });
  it('código curto do SHA-256 com 12 caracteres', () => {
    expect(codigoCurto('0123456789abcdef'.repeat(4))).toBe('0123456789ab');
  });
});

describe('permissões de tela', () => {
  it('reabrir: gestão de frota e admin de TI', () => {
    expect(podeReabrirChamado({ papeis: ['gestao_frota'] })).toBe(true);
    expect(podeReabrirChamado({ papeis: ['admin_ti'] })).toBe(true);
    expect(podeReabrirChamado({ papeis: ['gestor_filial'] })).toBe(false);
    expect(podeReabrirChamado(null)).toBe(false);
  });
  it('filtro de filial/departamento: só gestão de frota', () => {
    expect(podeFiltrarChamados({ papeis: ['gestao_frota'] })).toBe(true);
    expect(podeFiltrarChamados({ papeis: ['gestor_filial'] })).toBe(false);
    expect(podeFiltrarChamados(null)).toBe(false);
  });
});

describe('filtros da URL', () => {
  it('lê os searchParams com padrões seguros', () => {
    expect(lerFiltrosPagina({})).toEqual({
      aba: 'chamados',
      filial: undefined,
      departamento: undefined,
      soAtrasados: false,
      mais: 0,
    });
    expect(
      lerFiltrosPagina({
        aba: 'os',
        filial: 'f1',
        departamento: ['d1', 'd2'],
        atrasados: '1',
        mais: '2',
      }),
    ).toEqual({ aba: 'os', filial: 'f1', departamento: 'd1', soAtrasados: true, mais: 2 });
    expect(lerFiltrosPagina({ mais: 'x' }).mais).toBe(0);
    expect(lerFiltrosPagina({ mais: '-3' }).mais).toBe(0);
    expect(lerFiltrosPagina({ mais: '999' }).mais).toBe(20);
  });
  it('monta a URL trocando só o que mudou', () => {
    const f = lerFiltrosPagina({ filial: 'f1', atrasados: '1' });
    expect(hrefChamados(f)).toBe('/chamados?filial=f1&atrasados=1');
    expect(hrefChamados(f, { soAtrasados: false })).toBe('/chamados?filial=f1');
    expect(hrefChamados(f, { aba: 'os', mais: 1 })).toBe(
      '/chamados?aba=os&filial=f1&atrasados=1&mais=1',
    );
    expect(hrefChamados(lerFiltrosPagina({}))).toBe('/chamados');
  });
});

describe('consultasKanban', () => {
  it('uma consulta por etapa; resolvidos dos últimos 30 dias pedindo limite + 1', () => {
    const c = consultasKanban(lerFiltrosPagina({}), AGORA, true);
    expect(c.novo).toEqual({ etapa: 'novo', limite: 500 });
    expect(c.em_tratamento).toEqual({ etapa: 'em_tratamento', limite: 500 });
    expect(c.resolvido).toEqual({
      etapa: 'resolvido',
      desde: new Date('2026-10-28T12:00:00.000Z'),
      limite: 21,
    });
    expect(consultasKanban(lerFiltrosPagina({ mais: '2' }), AGORA, true).resolvido.limite).toBe(61);
  });
  it('aplica atrasados sempre e filial/departamento só para quem pode filtrar', () => {
    const f = lerFiltrosPagina({ filial: 'f1', departamento: 'd1', atrasados: '1' });
    expect(consultasKanban(f, AGORA, true).novo).toMatchObject({
      atrasado: true,
      filialId: 'f1',
      departamentoId: 'd1',
    });
    const semFiltro = consultasKanban(f, AGORA, false).novo;
    expect(semFiltro.atrasado).toBe(true);
    expect(semFiltro).not.toHaveProperty('filialId');
    expect(semFiltro).not.toHaveProperty('departamentoId');
  });
});

describe('carregarKanban', () => {
  it('busca as três colunas, ordena e detecta "ver mais"', async () => {
    const resolvidos = Array.from({ length: 21 }, (_, i) =>
      chamado({ id: `r${i}`, etapa: 'resolvido', status: 'resolvido' }),
    );
    const listar = vi.fn(async (f: FiltrosChamados = {}) =>
      f.etapa === 'novo' ? [chamado({ id: 'n1' })] : f.etapa === 'em_tratamento' ? [] : resolvidos,
    );
    const r = await carregarKanban({ listar }, lerFiltrosPagina({}), AGORA, false);
    expect(listar).toHaveBeenCalledTimes(3);
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    expect(r.dados.colunas.novo.map((c) => c.id)).toEqual(['n1']);
    expect(r.dados.colunas.em_tratamento).toEqual([]);
    expect(r.dados.colunas.resolvido).toHaveLength(20);
    expect(r.dados.maisResolvidos).toBe(true);
  });
  it('sem "ver mais" quando cabe no limite', async () => {
    const r = await carregarKanban({ listar: async () => [] }, lerFiltrosPagina({}), AGORA, false);
    expect(r).toEqual({
      ok: true,
      dados: { colunas: { novo: [], em_tratamento: [], resolvido: [] }, maisResolvidos: false },
    });
  });
  it('erro da API ou resposta fora do contrato vira mensagem', async () => {
    const f = lerFiltrosPagina({});
    expect(
      await carregarKanban(
        { listar: async () => Promise.reject(new ApiError(502, 'API fora do ar')) },
        f,
        AGORA,
        false,
      ),
    ).toEqual({ ok: false, erro: 'API fora do ar' });
    expect(
      await carregarKanban(
        { listar: async () => Promise.reject(new ZodError([])) },
        f,
        AGORA,
        false,
      ),
    ).toEqual({ ok: false, erro: 'A API respondeu fora do formato esperado.' });
    await expect(
      carregarKanban({ listar: async () => Promise.reject(new Error('bug')) }, f, AGORA, false),
    ).rejects.toThrow('bug');
  });
});

describe('carregarOpcoesFiltro', () => {
  it('mapeia filiais e departamentos para opções', async () => {
    const r = await carregarOpcoesFiltro({
      filiais: async () => [{ id: 'f1', nome: 'Filial Teste' }],
      departamentos: async () => [{ id: 'd1', codigo: 'agro', nome: 'Agro' }],
    });
    expect(r).toEqual({
      filiais: [{ valor: 'f1', rotulo: 'Filial Teste' }],
      departamentos: [{ valor: 'd1', rotulo: 'Agro' }],
    });
  });
  it('sem opções quando a API falha', async () => {
    const falha = async () => Promise.reject(new ApiError(500, 'x'));
    expect(await carregarOpcoesFiltro({ filiais: falha, departamentos: falha })).toEqual({
      filiais: [],
      departamentos: [],
    });
  });
});
