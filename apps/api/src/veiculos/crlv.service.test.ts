import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria } from '../__fixtures__/armazenamento';
import {
  FichaVeiculoRepositorioFalso,
  PESSOA_A,
  PESSOA_B,
  pessoa,
} from '../__fixtures__/ficha-veiculo';
import { POLO } from '../__fixtures__/veiculos';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import type { AuditoriaService } from '../core/auditoria.service';
import { CrlvService } from './crlv.service';
import { FichaVeiculoService } from './ficha.service';

const AGORA = new Date('2026-11-28T15:00:00Z');
const pdf = (texto = 'crlv-simulado') => ({
  buffer: Buffer.from(texto),
  mimetype: 'application/pdf',
  size: texto.length,
});
const sha = (texto: string) => createHash('sha256').update(texto).digest('hex');
const vencimento = new Date('2027-10-31T00:00:00Z');

function montar() {
  const repo = new FichaVeiculoRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const storage = new ArmazenamentoMemoria();
  const ficha = new FichaVeiculoService(repo, auditoria as unknown as AuditoriaService);
  const service = new CrlvService(
    repo,
    ficha,
    new EvidenciasService(storage),
    auditoria as unknown as AuditoriaService,
  );
  return { repo, auditoria, storage, service };
}

const gestor = pessoa('gestao_frota');
const condutorA = pessoa('condutor', { condutorId: PESSOA_A });
const condutorB = pessoa('condutor', { condutorId: PESSOA_B });

describe('CrlvService', () => {
  it('envia: confere o SHA-256, grava em documentos/<id>/<sha>.pdf e audita', async () => {
    const { storage, auditoria, service } = montar();
    const r = await service.enviar(
      POLO.id,
      pdf(),
      { vencimento, exercicio: '2026', sha256: sha('crlv-simulado') },
      gestor,
      AGORA,
    );
    expect(r).toMatchObject({
      vencimento: '2027-10-31',
      situacaoVencimento: 'em_dia',
      exercicio: '2026',
      liberado: false,
      sha256: sha('crlv-simulado'),
    });
    expect([...storage.objetos.keys()]).toEqual([
      `documentos/${r.documentoId}/${sha('crlv-simulado')}.pdf`,
    ]);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'documento.crlv_enviado',
        dados: { documentoId: r.documentoId, sha256: r.sha256, vencimento: '2027-10-31' },
      }),
    );
  });

  it('recusa sem arquivo, tipo errado e SHA-256 que não confere', async () => {
    const { service } = montar();
    await expect(service.enviar(POLO.id, undefined, { vencimento }, gestor)).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      service.enviar(POLO.id, { ...pdf(), mimetype: 'image/webp' }, { vencimento }, gestor),
    ).rejects.toMatchObject({ status: 415 });
    await expect(
      service.enviar(POLO.id, pdf(), { vencimento, sha256: 'b'.repeat(64) }, gestor),
    ).rejects.toThrow('SHA-256 informado não confere com o arquivo.');
  });

  it('liberar sem arquivo = 422; trocar o arquivo volta a não liberado', async () => {
    const { service } = montar();
    await expect(service.liberar(POLO.id, true, gestor)).rejects.toThrow(
      'Envie o CRLV antes de liberar.',
    );
    const enviado = await service.enviar(POLO.id, pdf(), { vencimento }, gestor, AGORA);
    expect((await service.liberar(POLO.id, true, gestor, AGORA)).liberado).toBe(true);
    // mesmo arquivo de novo: mantém; arquivo novo: volta a false, mesmo documento
    expect((await service.enviar(POLO.id, pdf(), { vencimento }, gestor, AGORA)).liberado).toBe(
      true,
    );
    const novo = await service.enviar(POLO.id, pdf('outro'), { vencimento }, gestor, AGORA);
    expect(novo).toMatchObject({ liberado: false, documentoId: enviado.documentoId });
  });

  it('condutor: só vinculado e com o CRLV liberado; senão 404', async () => {
    const { auditoria, service } = montar();
    await expect(service.metadados(POLO.id, condutorA)).rejects.toMatchObject({ status: 404 });
    await service.enviar(POLO.id, pdf(), { vencimento }, gestor, AGORA);
    // gestão vê antes de liberar
    expect((await service.metadados(POLO.id, gestor)).liberado).toBe(false);
    await expect(service.arquivo(POLO.id, condutorA)).rejects.toMatchObject({ status: 404 });
    await service.liberar(POLO.id, true, gestor, AGORA);
    expect((await service.metadados(POLO.id, condutorA)).liberado).toBe(true);
    const arquivo = await service.arquivo(POLO.id, condutorA);
    expect(arquivo.conteudo.toString()).toBe('crlv-simulado');
    expect(arquivo.nome).toBe(`CRLV-${POLO.placa}.pdf`);
    expect(auditoria.registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ acao: 'veiculo.crlv_baixado', entidadeId: POLO.id }),
    );
    // não vinculado
    await expect(service.arquivo(POLO.id, condutorB)).rejects.toMatchObject({ status: 404 });
    await expect(service.metadados(POLO.id, pessoa('condutor'))).rejects.toMatchObject({
      status: 404,
    });
  });

  it('arquivo sumido do storage = 404', async () => {
    const { storage, service } = montar();
    await service.enviar(POLO.id, pdf(), { vencimento }, gestor, AGORA);
    storage.objetos.clear();
    await expect(service.arquivo(POLO.id, gestor)).rejects.toThrow(
      'Arquivo do CRLV não encontrado.',
    );
  });
});
