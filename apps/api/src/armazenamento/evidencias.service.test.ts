import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ArmazenamentoMemoria, fotoFalsa } from '../__fixtures__/armazenamento';
import { TAMANHO_MAXIMO_EVIDENCIA } from './evidencias.schema';
import {
  EvidenciasService,
  chaveEvidencia,
  decodificarBase64,
  sha256Hex,
} from './evidencias.service';

describe('EvidenciasService', () => {
  it('confere o SHA-256, grava pelo conteúdo e lê de volta', async () => {
    const mem = new ArmazenamentoMemoria();
    const servico = new EvidenciasService(mem);
    const foto = await fotoFalsa('painel');
    const gravada = await servico.gravarBase64('km', 'r1', foto);
    expect(gravada).toEqual({
      chave: `km/r1/${foto.sha256}.jpg`,
      sha256: foto.sha256,
      mimetype: 'image/jpeg',
      tamanhoBytes: 6,
    });
    expect((await servico.ler(gravada.chave))?.toString()).toBe('painel');
  });

  it('recusa hash divergente, vazio e acima do limite', async () => {
    const servico = new EvidenciasService(new ArmazenamentoMemoria());
    const foto = await fotoFalsa('a');
    await expect(
      servico.gravarBase64('km', 'r1', { ...foto, sha256: 'b'.repeat(64) }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(servico.gravar('km', 'r1', Buffer.alloc(0), 'image/jpeg')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      servico.gravar('km', 'r1', Buffer.alloc(TAMANHO_MAXIMO_EVIDENCIA + 1), 'image/jpeg'),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
  });
});

describe('auxiliares', () => {
  it('decodifica base64 com prefixo data: e recusa lixo', () => {
    expect(decodificarBase64('data:image/png;base64,b2k=').toString()).toBe('oi');
    expect(decodificarBase64('b2k=').toString()).toBe('oi');
    expect(() => decodificarBase64('***')).toThrow(BadRequestException);
    expect(() => decodificarBase64('')).toThrow(BadRequestException);
  });

  it('chave por tipo, registro e hash', () => {
    expect(chaveEvidencia('cupom', 'x', 'f'.repeat(64), 'application/pdf')).toBe(
      `cupom/x/${'f'.repeat(64)}.pdf`,
    );
    expect(chaveEvidencia('a', 'b', 'c', 'text/plain')).toBe('a/b/c.bin');
    expect(sha256Hex(Buffer.from(''))).toMatch(/^e3b0c442/);
  });
});
