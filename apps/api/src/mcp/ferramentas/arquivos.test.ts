// Dados sintéticos (simulados). Os services dublês aplicam o C4 como os de verdade: pelo
// escopo da sessão recebida. É isso que o relatório precisa repassar.
import { ForbiddenException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria } from '../../__fixtures__/armazenamento';
import { configTeste } from '../../__fixtures__/config';
import {
  AGORA,
  DIRETORIA,
  FROTA,
  F_SINOP,
  F_SORRISO,
  GESTOR,
  porNome,
  rodar,
} from '../../__fixtures__/mcp';
import { ArquivosTemporariosService } from '../../armazenamento/arquivos-temporarios';
import { escopoDaSessao } from '../../auth/escopo';
import type { Autenticado } from '../../auth/usuario-atual';
import { diasDoPeriodo, nomeArquivo } from './arquivos';
import { criarFerramentas, type ServicosFerramentas } from './catalogo';

const E1 = 'e1000000-0000-4000-8000-000000000001';
const FILIAIS = [
  { id: F_SINOP, nome: 'AM Sinop', unidadePrime: null, cidade: 'Sinop', empresaId: E1 },
  { id: F_SORRISO, nome: 'AM Sorriso', unidadePrime: null, cidade: 'Sorriso', empresaId: E1 },
];

/** Filial visível pela sessão (como o `restringir` dos services). */
const visivel = (usuario: Autenticado, filialId: string) => {
  const ids = escopoDaSessao(usuario).filialIds;
  return !ids || ids.includes(filialId);
};

const linhaGasto = (filialId: string, valor: number) => ({
  filial: FILIAIS.find((f) => f.id === filialId)!.nome,
  filialId,
  categoria: 'combustivel',
  combustivel: 'diesel',
  valor,
  litros: 10,
});

const veiculo = (placa: string, filialId: string, condutor = 'João') => ({
  id: `c1000000-0000-4000-8000-00000000000${placa.length}`,
  placa,
  marca: 'Toyota',
  modelo: 'Hilux',
  situacao: 'ativo',
  cartaoStatus: 'liberado',
  filial: { id: filialId, nome: FILIAIS.find((f) => f.id === filialId)!.nome },
  departamento: null,
  condutores: [{ pessoaId: 'p1', nome: condutor, principal: true }],
  kmAtual: 18_500,
  revisao: { faltaKm: 1500 },
  crlv: { situacaoVencimento: 'em_dia' },
});

const abastecimento = (placa: string, filialId: string, status: string) => ({
  placa,
  filialId,
  condutor: 'João',
  ocorridoEm: new Date('2026-10-10T12:00:00Z'),
  posto: 'Posto Trevo',
  cidade: 'Sinop',
  combustivel: 'diesel',
  produtoPrime: 'DIESEL S10',
  litros: 40.5,
  valor: 250.65,
  precoLitro: 6.189,
  km: 18_000,
  status,
  motivoRecusa: status === 'recusado' ? 'Capacidade do tanque' : null,
});

function montar() {
  const indicadores = {
    gastos: vi.fn(async (_f: unknown, u: Autenticado) => ({
      linhas: [linhaGasto(F_SINOP, 1000.5), linhaGasto(F_SORRISO, 2000)].filter((l) =>
        visivel(u, l.filialId),
      ),
      origem: { combustivel: 'prime', manutencao: 'prime', locacao: 'prime' },
    })),
    bloqueios: vi.fn(async (_f: unknown, u: Autenticado) => ({
      linhas: [
        { filial: 'AM Sinop', filialId: F_SINOP, quantidade: 3 },
        { filial: 'AM Sorriso', filialId: F_SORRISO, quantidade: 5 },
      ].filter((l) => visivel(u, l.filialId)),
    })),
    opcoes: vi.fn(async (u: Autenticado) => ({
      empresas: [{ id: E1, codigo: '01', nome: 'Amazônia Máquinas' }],
      filiais: FILIAIS.filter((f) => visivel(u, f.id)),
      departamentos: [],
    })),
  };
  const economia = {
    economia: vi.fn().mockResolvedValue({
      de: '2026-10',
      ate: '2026-10',
      mesCidade: '2026-10',
      kpis: {
        gasto: 1000.5,
        economiaConservadora: 30.25,
        economiaMaxima: 50,
        percentualConservadora: 3,
        percentualMaxima: 5,
      },
      porCidade: [],
      cobertura: { abastecimentosComReferencia: 9, total: 10 },
    }),
  };
  const semanal = {
    semana: vi.fn().mockResolvedValue([
      {
        veiculoId: 'c1000000-0000-4000-8000-000000000009',
        placa: 'AAA1A11',
        modelo: 'Hilux',
        departamento: null,
        usuarios: [],
        status: 'pendente',
        prazo: new Date('2026-11-20T21:00:00Z'),
        ultimoChecklistEm: null,
        aprovacaoAte: null,
      },
    ]),
  };
  const chamados = {
    listar: vi.fn().mockResolvedValue([
      {
        etapa: 'novo',
        categoria: 'pneus',
        categoriaNome: 'Pneus',
        atrasado: true,
        protocolo: 'OS-1',
        placa: 'AAA1A11',
      },
    ]),
  };
  const ficha = {
    gestao: vi.fn(async (_f: unknown, u: Autenticado) =>
      [veiculo('RQP3E45', F_SINOP, 'João 123.456.789-09'), veiculo('SOR1R11', F_SORRISO)].filter(
        (v) => visivel(u, v.filial.id),
      ),
    ),
  };
  const veiculos = {
    porPlaca: vi
      .fn()
      .mockResolvedValue({ id: 'c1000000-0000-4000-8000-000000000007', placa: 'RQP3E45' }),
  };
  const abastecimentos = {
    listar: vi.fn(async (_f: unknown, escopo: { filialIds?: string[] }) =>
      [
        abastecimento('RQP3E45', F_SINOP, 'aprovado'),
        abastecimento('RQP3E45', F_SINOP, 'recusado'),
        abastecimento('SOR1R11', F_SORRISO, 'aprovado'),
      ].filter((a) => !escopo.filialIds || escopo.filialIds.includes(a.filialId)),
    ),
  };
  const armazenamento = new ArmazenamentoMemoria();
  const arquivos = new ArquivosTemporariosService(
    armazenamento,
    configTeste({ API_PUBLIC_URL: 'https://api.frota.test' }),
  );
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const lista = criarFerramentas({
    indicadores,
    economia,
    semanal,
    chamados,
    ficha,
    veiculos,
    abastecimentos,
    arquivos,
    auditoria,
  } as unknown as ServicosFerramentas);
  return {
    relatorio: porNome(lista, 'gerar_relatorio'),
    grafico: porNome(lista, 'gerar_grafico'),
    armazenamento,
    auditoria,
    indicadores,
    ficha,
    abastecimentos,
    veiculos,
  };
}

/** Conteúdo gravado no storage para o artefato `file`. */
function gravado(mem: ArmazenamentoMemoria, url: string) {
  const chave = new URL(url).searchParams.get('chave')!;
  const obj = mem.objetos.get(chave);
  expect(obj, chave).toBeDefined();
  return { chave, ...obj! };
}

async function celulas(conteudo: Buffer, aba = 'Dados') {
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(conteudo as unknown as ArrayBuffer);
  const valores: string[] = [];
  livro.getWorksheet(aba)!.eachRow((linha) =>
    linha.eachCell((c) => {
      valores.push(String(c.value));
    }),
  );
  return valores;
}

describe('gerar_relatorio', () => {
  it('gastos em XLSX: arquivo no storage, artefato file com link de 15 min e auditoria', async () => {
    const m = montar();
    const r = await rodar(
      m.relatorio,
      {
        tipo: 'gastos',
        formato: 'xlsx',
        filtros: { de: '2026-10', ate: '2026-10', agrupar: 'filial' },
      },
      FROTA,
    );
    expect(r.artefato).toMatchObject({
      kind: 'file',
      title: 'Relatório de gastos (XLSX)',
      subtitle: 'Toda a frota',
      name: 'relatorio-gastos-2026-10.xlsx',
      mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      period: { from: '2026-10', to: '2026-10' },
      expires: new Date(AGORA.getTime() + 15 * 60_000).toISOString(),
    });
    const a = r.artefato as { url: string; size: number };
    expect(a.url).toMatch(/^https:\/\/api\.frota\.test\/arquivos\/temporarios\?/);
    const obj = gravado(m.armazenamento, a.url);
    expect(obj.chave).toMatch(new RegExp(`^relatorios/${FROTA.usuarioId}/[0-9a-f-]{36}\\.xlsx$`));
    expect(obj.conteudo.length).toBe(a.size);
    const valores = await celulas(obj.conteudo);
    expect(valores).toContain('AM Sinop');
    expect(valores).toContain('AM Sorriso');
    expect(valores).toContain('Recorte: Toda a frota');
    expect(r.resumo).toMatch(/^Arquivo relatorio-gastos-2026-10\.xlsx pronto \(2 linhas, 10\/2026/);
    expect(r.resumo).toContain('R$ 3.000,50');
    expect(m.indicadores.gastos.mock.calls[0]![1]).toBe(FROTA);
    expect(m.auditoria.registrar).toHaveBeenCalledWith({
      atorId: FROTA.logtoId,
      acao: 'relatorio.gerado',
      entidade: 'relatorio',
      entidadeId: obj.chave,
      dados: expect.objectContaining({
        tipo: 'gastos',
        formato: 'xlsx',
        filtros: { de: '2026-10', ate: '2026-10', agrupar: 'filial' },
        linhas: 2,
        delegado: true,
      }),
    });
  });

  it('escopo C4: o gestor de filial não recebe linhas de outra filial', async () => {
    const m = montar();
    const r = await rodar(m.relatorio, { tipo: 'gastos', filtros: { agrupar: 'filial' } }, GESTOR);
    expect(r.artefato).toMatchObject({ subtitle: 'Sua área: AM Sinop' });
    const valores = await celulas(
      gravado(m.armazenamento, (r.artefato as { url: string }).url).conteudo,
    );
    expect(valores).toContain('AM Sinop');
    expect(valores.join('|')).not.toContain('Sorriso');

    const v = await rodar(m.relatorio, { tipo: 'veiculos', formato: 'xlsx' }, GESTOR);
    const placas = (
      await celulas(gravado(m.armazenamento, (v.artefato as { url: string }).url).conteudo)
    ).join('|');
    expect(placas).toContain('RQP3E45');
    expect(placas).not.toContain('SOR1R11');

    const ab = await rodar(m.relatorio, { tipo: 'abastecimentos' }, GESTOR);
    const linhas = (
      await celulas(gravado(m.armazenamento, (ab.artefato as { url: string }).url).conteudo)
    ).join('|');
    expect(linhas).not.toContain('SOR1R11');
    expect(m.abastecimentos.listar.mock.calls[0]![1]).toEqual(escopoDaSessao(GESTOR));
  });

  it('filtro de outra filial: recorte "fora da sua área" e nenhuma linha', async () => {
    const m = montar();
    const r = await rodar(
      m.relatorio,
      { tipo: 'bloqueios', filtros: { filial_id: F_SORRISO } },
      GESTOR,
    );
    expect(r.artefato).toMatchObject({ subtitle: 'Unidade fora da sua área' });
    expect(r.resumo).toContain('Arquivo relatorio-bloqueios-');
  });

  it('LGPD: CPF mascarado para quem não tem dados_pessoais:ler', async () => {
    const m = montar();
    const gestor = await rodar(m.relatorio, { tipo: 'veiculos' }, GESTOR);
    const deGestor = (
      await celulas(gravado(m.armazenamento, (gestor.artefato as { url: string }).url).conteudo)
    ).join('|');
    expect(deGestor).toContain('João ***.456.789-**');
    expect(deGestor).not.toContain('123.456.789-09');
    const frota = await rodar(m.relatorio, { tipo: 'veiculos' }, FROTA);
    const deFrota = (
      await celulas(gravado(m.armazenamento, (frota.artefato as { url: string }).url).conteudo)
    ).join('|');
    expect(deFrota).toContain('123.456.789-09');
  });

  it('PDF de veículos, abastecimentos por placa e os outros tipos', async () => {
    const m = montar();
    const pdf = await rodar(m.relatorio, { tipo: 'veiculos', formato: 'pdf' }, FROTA);
    expect(pdf.artefato).toMatchObject({
      mimetype: 'application/pdf',
      name: expect.stringMatching(/^relatorio-veiculos-2026-11-20\.pdf$/),
    });
    expect(
      gravado(m.armazenamento, (pdf.artefato as { url: string }).url)
        .conteudo.subarray(0, 5)
        .toString(),
    ).toBe('%PDF-');

    const ab = await rodar(
      m.relatorio,
      {
        tipo: 'abastecimentos',
        filtros: { placa: 'RQP3E45', de: '2026-09', ate: '2026-10', status: 'aprovado' },
      },
      FROTA,
    );
    expect(m.veiculos.porPlaca).toHaveBeenCalledWith('RQP3E45', FROTA, {});
    expect(m.abastecimentos.listar.mock.calls[0]![0]).toMatchObject({
      veiculoId: 'c1000000-0000-4000-8000-000000000007',
      status: 'aprovado',
      limite: 1000,
    });
    expect(ab.artefato).toMatchObject({ name: 'relatorio-abastecimentos-2026-09-a-2026-10.xlsx' });
    expect(ab.resumo).toContain('3 abastecimento(s) em 09/2026 a 10/2026');

    for (const tipo of ['economia', 'checklists', 'chamados', 'bloqueios'] as const) {
      const r = await rodar(m.relatorio, { tipo, formato: 'pdf' }, FROTA);
      expect(r.artefato.kind, tipo).toBe('file');
    }
  });

  it('tipo fora do perfil: diretoria não tem checklists:ler', async () => {
    const m = montar();
    await expect(rodar(m.relatorio, { tipo: 'checklists' }, DIRETORIA)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('filtro inválido do assunto vira erro de validação', async () => {
    const m = montar();
    await expect(
      rodar(m.relatorio, { tipo: 'gastos', filtros: { agrupar: 'placa' } }, FROTA),
    ).rejects.toThrow();
  });
});

describe('gerar_grafico', () => {
  it('PNG 1080×1080 dos bloqueios com a sessão de quem pede', async () => {
    const m = montar();
    const r = await rodar(
      m.grafico,
      {
        ferramenta: 'bloqueios_por_periodo',
        argumentos: { de: '2026-10', ate: '2026-10', agrupar: 'filial' },
        titulo: 'Bloqueios de outubro',
      },
      GESTOR,
    );
    expect(r.artefato).toMatchObject({
      kind: 'file',
      title: 'Bloqueios de outubro',
      mimetype: 'image/png',
      name: 'grafico-bloqueios-de-outubro-2026-10.png',
      subtitle: '10/2026 · Sua área: AM Sinop',
    });
    expect(m.indicadores.bloqueios.mock.calls[0]![1]).toBe(GESTOR);
    const png = gravado(m.armazenamento, (r.artefato as { url: string }).url).conteudo;
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
    expect(r.resumo).toContain('3 abastecimentos recusados');
    expect(m.auditoria.registrar.mock.calls[0]![0]).toMatchObject({
      acao: 'relatorio.gerado',
      dados: { tipo: 'grafico', formato: 'png', ferramenta: 'bloqueios_por_periodo' },
    });
  });

  it('gastos com título da própria consulta; só aceita consultas de barras ou séries', async () => {
    const m = montar();
    const r = await rodar(
      m.grafico,
      { ferramenta: 'gastos_por_periodo', argumentos: { agrupar: 'filial' } },
      FROTA,
    );
    expect(r.artefato).toMatchObject({
      title: 'Gastos da frota',
      name: 'grafico-gastos-da-frota-2026-11.png',
    });
    expect(() => m.grafico.entrada.parse({ ferramenta: 'buscar_veiculo' })).toThrow();
  });
});

describe('apoio', () => {
  it('diasDoPeriodo cobre o último dia do mês (bissexto incluso)', () => {
    expect(diasDoPeriodo({ de: '2026-01', ate: '2026-02' })).toEqual({
      desde: '2026-01-01',
      ate: '2026-02-28',
    });
    expect(diasDoPeriodo({ de: '2028-02', ate: '2028-02' })).toEqual({
      desde: '2028-02-01',
      ate: '2028-02-29',
    });
  });

  it('nomeArquivo só com ASCII', () => {
    expect(nomeArquivo('gráfico Gastos & Manutenção', '2026-10', 'png')).toBe(
      'grafico-gastos-manutencao-2026-10.png',
    );
  });
});
