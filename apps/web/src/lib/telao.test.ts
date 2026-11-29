import { describe, expect, it } from 'vitest';
import { apiFalsa, falha } from './__fixtures__/api-falsa';
import {
  CHAMADOS_EM_TRATAMENTO,
  CHAMADOS_NOVOS,
  GASTOS,
  PAINEL,
  SEMANA,
} from './__fixtures__/telao';
import { carregarTelao, resumirChamados, resumirChecklists, resumirGastos } from './telao';

const AGORA = new Date('2026-11-30T15:00:00Z');

describe('telão', () => {
  it('checklist semanal: contagem por status e placas bloqueadas em ordem', () => {
    const r = resumirChecklists(SEMANA as Parameters<typeof resumirChecklists>[0]);
    expect(r.total).toBe(4);
    expect(r.porStatus).toEqual({
      entregue: 1,
      pendente: 0,
      vence_24h: 1,
      em_aprovacao: 0,
      bloqueado: 2,
    });
    expect(r.bloqueados).toEqual(['QBX4F21', 'RAC2J09']);
    expect(resumirChecklists([]).bloqueados).toEqual([]);
  });

  it('chamados: abertos, atrasados e os mais recentes primeiro', () => {
    const c = (id: string, dia: number, atrasado = false) => ({
      id,
      protocolo: id,
      placa: null,
      categoria: 'x',
      etapa: 'novo' as const,
      atrasado,
      abertoEm: new Date(Date.UTC(2026, 10, dia)),
    });
    const r = resumirChamados([c('a', 1), c('b', 3, true), c('c', 2)], 2);
    expect(r).toMatchObject({ abertos: 3, atrasados: 1 });
    expect(r.recentes.map((x) => x.id)).toEqual(['b', 'c']);
  });

  it('gastos do mês por categoria, sem a linha sem categoria', () => {
    expect(resumirGastos('2026-11', GASTOS.linhas as never)).toEqual({
      mes: '2026-11',
      rotuloMes: 'nov/2026',
      combustivel: 1000.3,
      manutencao: 500,
      locacao: 0,
      total: 1500.3,
    });
  });

  it('carrega os quatro blocos com as rotas e filtros certos', async () => {
    const { api, chamadas } = apiFalsa({
      'GET /painel': PAINEL,
      'GET /checklists/semana': SEMANA,
      'GET /chamados': CHAMADOS_NOVOS,
      'GET /indicadores/gastos': GASTOS,
    });
    const d = await carregarTelao(api, AGORA);
    expect(chamadas.map((c) => c.caminho).sort()).toEqual([
      '/chamados?etapa=em_tratamento&limite=500',
      '/chamados?etapa=novo&limite=500',
      '/checklists/semana',
      '/indicadores/gastos?de=2026-11&ate=2026-11&agrupar=categoria',
      '/painel?visao=operacional',
    ]);
    expect(d.atualizadoEm).toBe(AGORA);
    expect(d.painel.ok && d.painel.dados.kpis).toHaveLength(2);
    expect(d.checklists.ok && d.checklists.dados.bloqueados).toEqual(['QBX4F21', 'RAC2J09']);
    expect(d.chamados.ok && d.chamados.dados.abertos).toBe(2);
    expect(d.chamados.ok && d.chamados.dados.recentes[0]!.categoria).toBe('Mecânica');
    expect(d.gastos.ok && d.gastos.dados.total).toBe(1500.3);
  });

  it('um bloco com erro não derruba os outros', async () => {
    const { api } = apiFalsa({
      'GET /painel': falha(403, 'Sem painel:ler.'),
      'GET /checklists/semana': SEMANA,
      'GET /chamados': CHAMADOS_EM_TRATAMENTO,
      'GET /indicadores/gastos': { linhas: 'x' },
    });
    const d = await carregarTelao(api, AGORA);
    expect(d.painel).toEqual({ ok: false, erro: 'Sem painel:ler.' });
    expect(d.checklists.ok).toBe(true);
    expect(d.chamados.ok && d.chamados.dados.recentes[0]!.categoria).toBe('mecanica');
    expect(d.gastos).toEqual({ ok: false, erro: 'Não foi possível carregar este bloco.' });
  });
});
