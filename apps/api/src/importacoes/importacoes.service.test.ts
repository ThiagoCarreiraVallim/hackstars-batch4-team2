import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { ImportacoesRepositorio } from './importacoes.repositorio';
import { enviarImportacaoSchema } from './importacoes.schema';
import { ImportacoesService, PLANILHA_FROTA_COM_PRIME } from './importacoes.service';

/** .xlsx sintético (dados inventados). */
export async function planilha(abas: Record<string, unknown[][]>): Promise<Buffer> {
  const livro = new ExcelJS.Workbook();
  for (const [nome, linhas] of Object.entries(abas)) livro.addWorksheet(nome).addRows(linhas);
  return Buffer.from(await livro.xlsx.writeBuffer());
}

export const RELACAO = {
  Araguaia: [
    ['PLACA', 'FILIAL', 'CONDUTOR', 'CNH', 'VALIDADE', 'TIPO FROTA', 'USO'],
    ['TST1A11', 'Sinop - Serviços', 'Pessoa Simulada', '01234567890', '10/10/2027', 'Localiza', ''],
    ['TST2B22', 'LRV - Peças', 'SEM CONDUTOR FIXO', '00000000000', 0, 'Propria', 'COLETIVO'],
    ['XX', 'Marte', 'x', '', '', 'Nave', ''],
  ],
};

const arquivo = (buffer: Buffer) => ({
  originalname: 'relacao.xlsx',
  buffer,
  size: buffer.length,
  mimetype: 'x',
});
const IMP = { id: 'i1' };

describe('ImportacoesService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: ImportacoesService;

  beforeEach(() => {
    repo = {
      listar: vi.fn().mockResolvedValue([]),
      porId: vi.fn().mockResolvedValue(null),
      jaImportado: vi.fn().mockResolvedValue(null),
      registrar: vi.fn(async (d) => ({ ...IMP, ...d })),
      filialExiste: vi.fn(async (id: string) => id === '7a000000-0000-4000-8000-000000000001'),
      temDadosPrime: vi.fn().mockResolvedValue(false),
      aplicarRelacaoVeiculos: vi.fn().mockResolvedValue({ criados: 1, atualizados: 1, avisos: [] }),
      aplicarOrcamento: vi.fn().mockResolvedValue({ criados: 2, atualizados: 0, avisos: [] }),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new ImportacoesService(
      repo as unknown as ImportacoesRepositorio,
      { registrar } as unknown as AuditoriaService,
    );
  });

  it('prévia: valida, guarda erros por linha, mascara CNH e não grava', async () => {
    const r = await servico.enviar(
      arquivo(await planilha(RELACAO)),
      enviarImportacaoSchema.parse({ fonte: 'planilha_frota' }),
      'sub-1',
    );
    expect(r.aplicada).toBe(false);
    expect(r.previa).toHaveLength(2);
    expect((r.previa[0] as { condutor: { cnh: string } }).condutor.cnh).toBe('*******7890');
    expect(repo.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        situacao: 'validada',
        linhasTotal: 3,
        linhasValidas: 2,
        linhasErro: 1,
        sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
        erros: [{ linha: 4, mensagem: expect.stringContaining('[Araguaia] placa inválida') }],
      }),
      expect.any(Date),
    );
    expect(repo.aplicarRelacaoVeiculos).not.toHaveBeenCalled();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('aplicar: grava só os válidos e audita o resumo', async () => {
    const r = await servico.enviar(
      arquivo(await planilha(RELACAO)),
      enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar: 'true' }),
      'sub-1',
    );
    expect(r.aplicada).toBe(true);
    expect(repo.aplicarRelacaoVeiculos.mock.calls[0]![0]).toHaveLength(2);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'importacao.planilha_frota', origem: 'importacao' }),
    );
  });

  it('orçamento exige ano e filial existente', async () => {
    expect(enviarImportacaoSchema.safeParse({ fonte: 'planilha_orcamento' }).success).toBe(false);
    const buffer = await planilha({
      Frota: [['JANEIRO'], [null, 'ADM', 'Serviços'], ['CARTÃO'], ['Diesel', 100, 200]],
    });
    await expect(
      servico.enviar(
        arquivo(buffer),
        enviarImportacaoSchema.parse({
          fonte: 'planilha_orcamento',
          ano: '2026',
          filialId: '7a000000-0000-4000-8000-000000000009',
        }),
        's',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const r = await servico.enviar(
      arquivo(buffer),
      enviarImportacaoSchema.parse({
        fonte: 'planilha_orcamento',
        ano: '2026',
        filialId: '7a000000-0000-4000-8000-000000000001',
        aplicar: 'true',
      }),
      's',
    );
    expect(r.aplicacao).toEqual({ criados: 2, atualizados: 0, avisos: [] });
    expect(repo.aplicarOrcamento.mock.calls[0]![0]).toHaveLength(2);
  });

  it('arquivo ausente, inválido, grande ou já importado', async () => {
    const dados = enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar: 'true' });
    await expect(servico.enviar(undefined, dados, 's')).rejects.toBeInstanceOf(BadRequestException);
    await expect(servico.enviar(arquivo(Buffer.from('oi')), dados, 's')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      servico.enviar({ ...arquivo(Buffer.from('oi')), size: 10 * 1024 * 1024 }, dados, 's'),
    ).rejects.toBeInstanceOf(BadRequestException);
    repo.jaImportado!.mockResolvedValueOnce({ id: 'antiga' });
    await expect(
      servico.enviar(arquivo(await planilha(RELACAO)), dados, 's'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('sem linha válida a importação falha e nada é aplicado', async () => {
    const r = await servico.enviar(
      arquivo(await planilha({ Araguaia: [RELACAO.Araguaia[0]!, RELACAO.Araguaia[3]!] })),
      enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar: 'true' }),
      's',
    );
    expect(r.aplicada).toBe(false);
    expect(repo.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ situacao: 'falhou' }),
      expect.any(Date),
    );
  });

  it('banco com dado do Prime recusa a planilha de frota com 409 (prévia e aplicação)', async () => {
    repo.temDadosPrime!.mockResolvedValue(true);
    const buffer = await planilha(RELACAO);
    for (const aplicar of [undefined, 'true']) {
      const erro = await servico
        .enviar(
          arquivo(buffer),
          enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar }),
          's',
        )
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ConflictException);
      expect((erro as ConflictException).message).toBe(PLANILHA_FROTA_COM_PRIME);
    }
    expect(PLANILHA_FROTA_COM_PRIME).toMatch(/importar:prime/);
    expect(repo.registrar).not.toHaveBeenCalled();
    expect(repo.aplicarRelacaoVeiculos).not.toHaveBeenCalled();
    // o orçamento não tem placa nem pessoa: continua aceito
    const r = await servico.enviar(
      arquivo(
        await planilha({
          Frota: [['JANEIRO'], [null, 'ADM', 'Serviços'], ['CARTÃO'], ['Diesel', 100, 200]],
        }),
      ),
      enviarImportacaoSchema.parse({
        fonte: 'planilha_orcamento',
        ano: '2026',
        filialId: '7a000000-0000-4000-8000-000000000001',
      }),
      's',
    );
    expect(r.aplicada).toBe(false);
  });

  it('lista e detalhe com 404', async () => {
    expect(await servico.listar({ limite: 10, offset: 0 })).toEqual([]);
    await expect(servico.detalhe('x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
