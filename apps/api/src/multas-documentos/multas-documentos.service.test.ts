import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { MultasDocumentosRepositorio } from './multas-documentos.repositorio';
import {
  filtrosDocumentosSchema,
  filtrosMultasSchema,
  type DocumentoLinha,
  type MultaLinha,
} from './multas-documentos.schema';
import { MultasDocumentosService } from './multas-documentos.service';

const AGORA = new Date('2026-11-28T15:00:00Z');
const V = 'c1000000-0000-4000-8000-000000000005';
const multa = (id: string, extra: Partial<MultaLinha> = {}): MultaLinha => ({
  id,
  veiculoId: V,
  placa: 'RQP3E45',
  condutorId: null,
  dataInfracao: AGORA,
  codigoInfracao: null,
  ait: '4471-22',
  local: null,
  descricao: 'Velocidade',
  valor: 195.23,
  prazoRecurso: new Date('2026-12-20T00:00:00Z'),
  prazoIndicacao: new Date('2026-11-30T00:00:00Z'),
  status: 'recebida',
  simulado: true,
  ...extra,
});
const doc = (id: string, vencimento: Date | null): DocumentoLinha => ({
  id,
  veiculoId: V,
  placa: 'RQP3E45',
  condutorId: null,
  tipo: 'crlv',
  descricao: null,
  vencimento,
  prazoEnvioDias: 30,
  enviado: false,
  revisao: 'pendente',
  simulado: true,
});

function criar() {
  const repo = {
    multas: vi
      .fn()
      .mockResolvedValue([
        multa('m1'),
        multa('m2', { status: 'paga' }),
        multa('m3', { prazoIndicacao: null, prazoRecurso: null }),
      ]),
    multaPorId: vi.fn(async (id: string) => (id === 'm1' ? multa('m1') : null)),
    criarMulta: vi.fn(async () => multa('m9')),
    atualizarMulta: vi.fn(async () => multa('m1', { status: 'paga' })),
    documentos: vi
      .fn()
      .mockResolvedValue([
        doc('d1', new Date('2026-12-10T00:00:00Z')),
        doc('d2', new Date('2027-12-10T00:00:00Z')),
        doc('d3', new Date('2026-01-01T00:00:00Z')),
      ]),
    documentoPorId: vi.fn(async (id: string) => (id === 'd1' ? doc('d1', null) : null)),
    criarDocumento: vi.fn(async () => doc('d9', null)),
    atualizarDocumento: vi.fn(async () => doc('d1', new Date('2027-01-01T00:00:00Z'))),
  };
  const registrar = vi.fn().mockResolvedValue(undefined);
  return {
    repo,
    registrar,
    s: new MultasDocumentosService(
      repo as unknown as MultasDocumentosRepositorio,
      { registrar } as unknown as AuditoriaService,
    ),
  };
}

describe('MultasDocumentosService', () => {
  it('multas no contrato do agente, com prazo mais próximo e filtro de alerta', async () => {
    const { s, repo } = criar();
    const todas = await s.multas(filtrosMultasSchema.parse({ veiculoId: V }), AGORA);
    expect(repo.multas).toHaveBeenCalledWith({ veiculoId: V });
    expect(todas[0]).toMatchObject({
      prazoRecurso: '2026-12-20',
      prazoIndicacao: '2026-11-30',
      prazoSituacao: { situacao: 'vencendo', dias: 2 },
    });
    expect(todas[1]!.prazoSituacao).toBeNull();
    expect(
      (await s.multas(filtrosMultasSchema.parse({ prazo: 'alerta' }), AGORA)).map((m) => m.id),
    ).toEqual(['m1']);
  });

  it('multas: cria, atualiza, audita, 404', async () => {
    const { s, registrar, repo } = criar();
    await s.criarMulta(
      { veiculoId: V, dataInfracao: AGORA, descricao: 'x', valor: 1, status: 'recebida' },
      's',
    );
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'multa.criada' }));
    expect((await s.atualizarMulta('m1', { status: 'paga' }, 's')).status).toBe('paga');
    await expect(s.multaDetalhe('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.atualizarMulta('x', { status: 'paga' }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    repo.atualizarMulta.mockResolvedValueOnce(null as never);
    await expect(s.atualizarMulta('m1', { status: 'paga' }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await s.multaDetalhe('m1', AGORA)).ait).toBe('4471-22');
  });

  it('documentos: vencimento com o prazo de envio, filtros e CRUD', async () => {
    const { s, registrar, repo } = criar();
    const alerta = await s.documentos(
      filtrosDocumentosSchema.parse({ vencimento: 'alerta' }),
      AGORA,
    );
    expect(alerta.map((d) => [d.id, d.situacaoVencimento.situacao])).toEqual([
      ['d1', 'vencendo'],
      ['d3', 'vencido'],
    ]);
    expect(
      await s.documentos(filtrosDocumentosSchema.parse({ vencimento: 'em_dia' }), AGORA),
    ).toHaveLength(1);
    expect(await s.documentos(filtrosDocumentosSchema.parse({}), AGORA)).toHaveLength(3);
    await s.criarDocumento({ veiculoId: V, tipo: 'crlv', prazoEnvioDias: 30 }, 's');
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'documento.criado' }));
    expect((await s.atualizarDocumento('d1', { prazoEnvioDias: 10 }, 's')).vencimento).toBe(
      '2027-01-01',
    );
    await expect(s.documentoDetalhe('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.atualizarDocumento('x', { prazoEnvioDias: 1 }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    repo.atualizarDocumento.mockResolvedValueOnce(null as never);
    await expect(s.atualizarDocumento('d1', { prazoEnvioDias: 1 }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await s.documentoDetalhe('d1', AGORA)).situacaoVencimento.situacao).toBe('sem_data');
  });
});
