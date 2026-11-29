import { describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { ApiError, type FiltrosChamados } from './api';
import { chamado } from './__fixtures__/chamado';
import {
  carregarKanban,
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
const F1 = 'f1000000-0000-4000-8000-000000000001';
const F2 = 'f2000000-0000-4000-8000-000000000002';
const D1 = 'd1000000-0000-4000-8000-000000000001';
const D2 = 'd2000000-0000-4000-8000-000000000002';
const E1 = 'e1000000-0000-4000-8000-000000000001';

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
  it('reabrir: só o gestor de frota (#127)', () => {
    expect(podeReabrirChamado({ papeis: ['gestao_frota'] })).toBe(true);
    expect(podeReabrirChamado({ papeis: ['gestor_filial'] })).toBe(false);
    expect(podeReabrirChamado({ papeis: ['diretoria'] })).toBe(false);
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
      empresas: [],
      filial: undefined,
      departamento: undefined,
      soAtrasados: false,
      mais: 0,
    });
    // empresa, unidade e setor vêm do filtro global do topo (filial_id, departamento)
    expect(
      lerFiltrosPagina({
        aba: 'os',
        empresa: E1,
        filial_id: F1,
        departamento: [D1, D2],
        atrasados: '1',
        mais: '2',
      }),
    ).toEqual({
      aba: 'os',
      empresas: [E1],
      filial: F1,
      departamento: D1,
      soAtrasados: true,
      mais: 2,
    });
    expect(lerFiltrosPagina({ filial: F1, filial_id: 'x' }).filial).toBeUndefined();
    expect(lerFiltrosPagina({ mais: 'x' }).mais).toBe(0);
    expect(lerFiltrosPagina({ mais: '-3' }).mais).toBe(0);
    expect(lerFiltrosPagina({ mais: '999' }).mais).toBe(20);
  });
  it('monta a URL trocando só o que mudou', () => {
    const f = lerFiltrosPagina({ filial_id: F1, atrasados: '1' });
    expect(hrefChamados(f)).toBe(`/chamados?filial_id=${F1}&atrasados=1`);
    expect(hrefChamados(f, { soAtrasados: false })).toBe(`/chamados?filial_id=${F1}`);
    expect(hrefChamados(f, { aba: 'os', mais: 1 })).toBe(
      `/chamados?aba=os&filial_id=${F1}&atrasados=1&mais=1`,
    );
    expect(hrefChamados(lerFiltrosPagina({ empresa: E1, departamento: D1 }))).toBe(
      `/chamados?empresa=${E1}&departamento=${D1}`,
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
    const f = lerFiltrosPagina({ filial_id: F1, departamento: D1, atrasados: '1' });
    expect(consultasKanban(f, AGORA, true).novo).toMatchObject({
      atrasado: true,
      filialId: F1,
      departamentoId: D1,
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
  it('empresa do topo sem unidade: só os chamados das unidades dela', async () => {
    const unidades = [
      { id: F1, nome: 'Um', cidade: 'Um', codigo: null, empresaId: E1 },
      { id: F2, nome: 'Dois', cidade: 'Dois', codigo: null, empresaId: 'outra' },
    ];
    const listar = vi.fn(async () => [
      chamado({ id: 'a', filial_id: F1 }),
      chamado({ id: 'b', filial_id: F2 }),
    ]);
    const f = lerFiltrosPagina({ empresa: E1 });
    const r = await carregarKanban({ listar }, f, AGORA, true, unidades);
    expect(r.ok && r.dados.colunas.novo.map((c) => c.id)).toEqual(['a']);
    // sem poder filtrar (gestor de filial), a API já aplica o escopo dele
    const sem = await carregarKanban({ listar }, f, AGORA, false, unidades);
    expect(sem.ok && sem.dados.colunas.novo).toHaveLength(2);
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
