import { describe, expect, it } from 'vitest';
import { EMPRESA_A, FILIAL_ALFA, FILIAL_BETA } from '../__fixtures__/gastos-c3';
import { MetasRepositorioFalso, NotaFrotaRepositorioFalso } from '../__fixtures__/metas';
import { DESENVOLVIMENTO } from '../auth/usuario-atual';
import { resolverRecorte } from '../metas/recorte';
import { filtrosNotaSchema, type ChamadoNota } from './nota-frota.schema';
import { NotaFrotaService, cadastroCompleto, chamadoNoPrazo, juntar } from './nota-frota.service';

const AGORA = new Date('2026-12-05T12:00:00Z');
const servico = () =>
  new NotaFrotaService(new NotaFrotaRepositorioFalso(), new MetasRepositorioFalso());
const nov = (extra: Record<string, unknown> = {}) =>
  filtrosNotaSchema.parse({ de: '2026-11', ate: '2026-11', ...extra });

describe('NotaFrotaService', () => {
  it('por filial: pesos 30/30/20/20, da melhor para a pior', async () => {
    const r = await servico().nota(nov(), DESENVOLVIMENTO, AGORA);
    expect(r.periodo).toEqual({ de: '2026-11', ate: '2026-11' });
    expect(r.pesos).toEqual({
      checklists_em_dia: 30,
      chamados_no_prazo: 30,
      cadastros_completos: 20,
      chamados_com_responsavel: 20,
    });
    expect(r.itens.map((i) => [i.chave, i.rotulo, i.empresa, i.nota, i.faixa])).toEqual([
      [FILIAL_ALFA, 'Alfa', 'Empresa A', 100, 'boa'],
      [FILIAL_BETA, 'Beta', 'Empresa B', 7.5, 'critica'],
    ]);
    // geral: checklists 9/12, chamados 1/2, cadastros 2/3, com responsável 1/2
    expect(r.geral.nota).toBe(60.8);
    expect(r.geral.componentes.map((c) => c.detalhe)).toEqual([
      '9 de 12 veículo-semanas',
      '1 de 2 chamados',
      '2 de 3 cadastros',
      '1 de 2 chamados',
    ]);
  });

  it('cadastro completo conta só pessoas da própria filial', async () => {
    const r = await servico().nota(nov({ filialId: FILIAL_ALFA }), DESENVOLVIMENTO, AGORA);
    const cad = r.geral.componentes.find((c) => c.codigo === 'cadastros_completos')!;
    // a pessoa sem CNH é de outra filial (Beta): não entra
    expect(cad.detalhe).toBe('2 de 2 cadastros');
  });

  it('por empresa e por mês (cadastro entra uma vez por filial)', async () => {
    const emp = await servico().nota(nov({ agrupar: 'empresa' }), DESENVOLVIMENTO, AGORA);
    expect(emp.itens.map((i) => [i.chave, i.nota])).toEqual([
      [EMPRESA_A, 100],
      [expect.any(String), 7.5],
    ]);
    const mes = await servico().nota(
      filtrosNotaSchema.parse({ de: '2026-10', ate: '2026-11', agrupar: 'mes' }),
      DESENVOLVIMENTO,
      AGORA,
    );
    expect(mes.itens.map((i) => [i.chave, i.rotulo])).toEqual([
      ['2026-10', '10/2026'],
      ['2026-11', '11/2026'],
    ]);
    expect(mes.itens[1]!.nota).toBe(60.8);
    const cad = mes.geral.componentes.find((c) => c.codigo === 'cadastros_completos')!;
    expect(cad.detalhe).toBe('2 de 3 cadastros');
  });

  it('porFilial para diretoria e painel; recorte vazio', async () => {
    const s = servico();
    const r = await s.porFilial(resolverRecorte(nov(), {}, AGORA), AGORA);
    expect(r.filiais.map((f) => [f.filialId, f.empresaId, f.nota])).toEqual([
      [FILIAL_ALFA, EMPRESA_A, 100],
      [FILIAL_BETA, expect.any(String), 7.5],
    ]);
    const vazio = await s.porFilial({ ...resolverRecorte(nov(), {}, AGORA), vazio: true }, AGORA);
    expect(vazio).toMatchObject({ filiais: [], geral: { nota: null, faixa: 'sem_dados' } });
    expect(juntar(new Map(), ['x']).checklists).toEqual({ emDia: 0, total: 0 });
  });
});

describe('regras auxiliares', () => {
  const chamado = (c: Partial<ChamadoNota>): ChamadoNota => ({
    id: 'c',
    filialId: 'f',
    status: 'aberto',
    slaHoras: 24,
    responsavel: null,
    abertoEm: new Date('2026-11-10T12:00:00Z'),
    resolvidoEm: null,
    ...c,
  });

  it('chamado no prazo: resolvido ou aberto dentro do prazo', () => {
    expect(chamadoNoPrazo(chamado({}), new Date('2026-11-11T11:00:00Z'))).toBe(true);
    expect(chamadoNoPrazo(chamado({}), new Date('2026-11-12T13:00:00Z'))).toBe(false);
    expect(
      chamadoNoPrazo(
        chamado({ status: 'resolvido', resolvidoEm: new Date('2026-11-13T12:00:00Z') }),
        AGORA,
      ),
    ).toBe(false);
    // resolvido sem data de resolução não conta
    expect(chamadoNoPrazo(chamado({ status: 'resolvido' }), AGORA)).toBe(false);
  });

  it('cadastro completo: celular e, para condutor, validade da CNH', () => {
    const p = { id: 'p', filialId: 'f', papel: 'condutor', cnhValidade: new Date(), telefones: 1 };
    expect(cadastroCompleto(p)).toBe(true);
    expect(cadastroCompleto({ ...p, telefones: 0 })).toBe(false);
    expect(cadastroCompleto({ ...p, cnhValidade: null })).toBe(false);
    expect(cadastroCompleto({ ...p, papel: 'gestor_filial', cnhValidade: null })).toBe(true);
  });
});
