import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  DEP_SERVICOS,
  EMPRESA_A,
  FILIAL_ALFA,
  FILIAL_BETA,
  FonteGastosFalsa,
  LINHAS_C3,
} from '../__fixtures__/gastos-c3';
import { MetasRepositorioFalso, NotaFrotaRepositorioFalso } from '../__fixtures__/metas';
import type { AbastecimentosService } from '../abastecimentos/abastecimentos.service';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { MetasService } from '../metas/metas.service';
import { NotaFrotaService } from '../nota-frota/nota-frota.service';
import { filtrosDiretoriaSchema } from './diretoria.schema';
import { DiretoriaService, MSG_SEM_PERFIL, podeVerDiretoria } from './diretoria.service';

const AGORA = new Date('2026-12-05T12:00:00Z');
const NOV = filtrosDiretoriaSchema.parse({ de: '2026-11', ate: '2026-11' });
const pessoa = (papel: string): Autenticado => ({
  ...DESENVOLVIMENTO,
  papel: null,
  papeis: [papel],
});

function criar(fonte = new FonteGastosFalsa()) {
  const consumo = vi.fn().mockResolvedValue([]);
  const repo = new MetasRepositorioFalso();
  const metas = new MetasService(
    repo,
    fonte,
    { consumo } as unknown as AbastecimentosService,
    { registrar: vi.fn() } as unknown as AuditoriaService,
  );
  const notas = new NotaFrotaService(new NotaFrotaRepositorioFalso(), repo);
  return new DiretoriaService(metas, notas, fonte);
}

describe('DiretoriaService', () => {
  it('só diretoria e gestão de frota (e a sessão de dev)', async () => {
    expect(podeVerDiretoria(pessoa('diretoria'))).toBe(true);
    expect(podeVerDiretoria(pessoa('gestao_frota'))).toBe(true);
    expect(podeVerDiretoria(DESENVOLVIMENTO)).toBe(true);
    expect(podeVerDiretoria(pessoa('gestor_filial'))).toBe(false);
    expect(podeVerDiretoria(SERVICO)).toBe(false);
    await expect(criar().resumo(NOV, pessoa('gestor_filial'), AGORA)).rejects.toThrow(
      new ForbiddenException(MSG_SEM_PERFIL),
    );
    await expect(criar().ranking(NOV, pessoa('gestor_filial'), AGORA)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('resumo: gasto vs. período anterior, meta, nota média e destaques', async () => {
    const r = await criar().resumo(NOV, pessoa('diretoria'), AGORA);
    expect(r).toMatchObject({
      gastoTotal: 15800,
      gastoPeriodoAnterior: 7000,
      variacaoPct: 125.7,
      excessoMetaReais: -7628.62,
      notaMedia: 53.8,
      filiais: 2,
      gastoMensal: [{ mes: '2026-11', combustivel: 9800, manutencao: 4000, locacao: 2000 }],
      ondeEconomizar: [],
      origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' },
      simulado: true,
    });
    expect(r.porEmpresa[0]).toEqual({
      empresaId: EMPRESA_A,
      empresa: 'Empresa A',
      filiais: 1,
      gasto: 12100,
      excessoMetaReais: -1928.62,
      notaMedia: 100,
    });
    expect(r.melhores.map((m) => [m.posicao, m.filialId])).toEqual([
      [1, FILIAL_ALFA],
      [2, FILIAL_BETA],
    ]);
    // com só 2 filiais, as piores não repetem as melhores
    expect(r.piores).toEqual([]);
  });

  it('onde economizar: só filial acima da meta, maior excesso primeiro', async () => {
    const linhas = LINHAS_C3.map((l) =>
      l.filial === FILIAL_ALFA && l.departamento === DEP_SERVICOS && l.categoria === 'manutencao'
        ? { ...l, valor: 6000 }
        : l,
    );
    const r = await criar(new FonteGastosFalsa(linhas)).resumo(NOV, pessoa('diretoria'), AGORA);
    expect(r.ondeEconomizar).toHaveLength(1);
    expect(r.ondeEconomizar[0]).toMatchObject({
      filialId: FILIAL_ALFA,
      combustivelPct: 108,
      manutencaoPct: 109,
    });
    expect(r.ondeEconomizar[0]!.excessoMetaReais).toBeGreaterThan(0);
  });

  it('ranking com gasto, excesso e diferença entre a melhor e a pior', async () => {
    const r = await criar().ranking(NOV, pessoa('gestao_frota'), AGORA);
    expect(r.itens.map((i) => [i.posicao, i.filial, i.nota, i.gasto])).toEqual([
      [1, 'Alfa', 100, 12100],
      [2, 'Beta', 7.5, 3700],
    ]);
    expect(r.diferencaMelhorPior).toBe(92.5);
    const vazio = await criar().ranking(
      filtrosDiretoriaSchema.parse({ de: '2025-01', ate: '2025-01', filialId: FILIAL_ALFA }),
      pessoa('diretoria'),
      AGORA,
    );
    expect(vazio.itens.map((i) => i.filialId)).toEqual([FILIAL_ALFA]);
  });
});
