import { GetObjectCommand } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria } from '../__fixtures__/armazenamento';
import { configTeste } from '../__fixtures__/config';
import { ArmazenamentoS3 } from './armazenamento';
import {
  ArquivosTemporariosService,
  ROTA_LOCAL,
  VALIDADE_URL_S,
  trechoChave,
  type LinkLocal,
} from './arquivos-temporarios';

const AGORA = new Date('2026-11-20T15:00:00Z');
const arquivo = {
  dono: '00000000-0000-4000-8000-000000000001',
  conteudo: Buffer.from('planilha'),
  mimetype: 'application/pdf',
  nome: 'relatorio-gastos-2026-10.pdf',
};

const link = (url: string): LinkLocal => {
  const q = new URL(url).searchParams;
  return {
    chave: q.get('chave')!,
    nome: q.get('nome')!,
    tipo: q.get('tipo')!,
    expira: Number(q.get('expira')),
    assinatura: q.get('assinatura')!,
  };
};

describe('ArquivosTemporariosService', () => {
  it('storage sem S3: grava em relatorios/<dono>/ e devolve link assinado de 15 min', async () => {
    const mem = new ArmazenamentoMemoria();
    const s = new ArquivosTemporariosService(
      mem,
      configTeste({ API_PUBLIC_URL: 'https://api.x/' }),
    );
    const r = await s.publicar(arquivo, AGORA);
    expect(r.chave).toMatch(
      /^relatorios\/00000000-0000-4000-8000-000000000001\/[0-9a-f-]{36}\.pdf$/,
    );
    expect(mem.objetos.get(r.chave)?.mimetype).toBe('application/pdf');
    expect(r).toMatchObject({ nome: arquivo.nome, tamanho: 8 });
    expect(r.expira.getTime() - AGORA.getTime()).toBe(VALIDADE_URL_S * 1000);
    expect(r.url.startsWith(`https://api.x${ROTA_LOCAL}?`)).toBe(true);
    const l = link(r.url);
    expect(s.valido(l, AGORA)).toBe(true);
    expect(await s.ler(l.chave)).toEqual(arquivo.conteudo);
  });

  it('recusa link adulterado, vencido ou fora de relatorios/', async () => {
    const s = new ArquivosTemporariosService(new ArmazenamentoMemoria(), configTeste());
    const r = await s.publicar(arquivo, AGORA);
    expect(r.url.startsWith('http://localhost:4000/')).toBe(true);
    const l = link(r.url);
    expect(s.valido({ ...l, nome: 'outro.pdf' }, AGORA)).toBe(false);
    expect(s.valido({ ...l, assinatura: 'x' }, AGORA)).toBe(false);
    expect(s.valido(l, new Date(AGORA.getTime() + (VALIDADE_URL_S + 1) * 1000))).toBe(false);
    const fora = link(s.urlLocal('checklists/c1/foto.jpg', 'f.jpg', 'image/jpeg', r.expira));
    expect(s.valido(fora, AGORA)).toBe(false);
    // outra chave de serviço não valida o mesmo link
    const outro = new ArquivosTemporariosService(
      new ArmazenamentoMemoria(),
      configTeste({ API_SERVICE_TOKEN: 'outro-token-de-servico-com-32-caracteres' }),
    );
    expect(outro.valido(l, AGORA)).toBe(false);
  });

  it('com S3: URL pré-assinada do próprio bucket', async () => {
    const send = vi.fn().mockResolvedValue({});
    const assinar = vi.fn().mockResolvedValue('https://bucket.s3/x?X-Amz-Signature=1');
    const s3 = new ArmazenamentoS3('bucket', { send } as never, assinar);
    const s = new ArquivosTemporariosService(s3, configTeste());
    const r = await s.publicar(arquivo, AGORA);
    expect(r.url).toBe('https://bucket.s3/x?X-Amz-Signature=1');
    const [comando, segundos] = assinar.mock.calls[0]!;
    expect(comando).toBeInstanceOf(GetObjectCommand);
    expect(comando.input).toMatchObject({ Bucket: 'bucket', Key: r.chave });
    expect(segundos).toBe(VALIDADE_URL_S);
  });

  it('trechoChave deixa só o que a chave aceita', () => {
    expect(trechoChave('Sub|Logto@123')).toBe('sub-logto-123');
    expect(trechoChave('!!!')).toBe('anonimo');
  });
});
