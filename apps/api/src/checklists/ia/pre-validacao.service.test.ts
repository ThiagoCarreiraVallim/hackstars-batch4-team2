// PreValidacaoService com cliente de visão e repositórios falsos: nunca chama a AWS. As
// "fotos" são textos sintéticos (o cliente falso reconhece pelo conteúdo).
import { createHash } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configTeste } from '../../__fixtures__/config';
import type { Autenticado } from '../../auth/usuario-atual';
import {
  ClienteVisaoFalso,
  analisePainel,
  analiseVazia,
  analiseVeiculo,
} from './__fixtures__/cliente-visao-falso';
import { PreValidacaoRepositorioFalso } from './__fixtures__/pre-validacao-repositorio-falso';
import { ValidacaoFotosRepositorioFalso } from './__fixtures__/validacao-fotos-repositorio-falso';
import type { ClienteVisao } from './cliente-visao';
import { type AnaliseFoto } from './cliente-visao';
import { LIMITE_POR_MINUTO, TEXTO_IA_DESLIGADA, TEXTO_SEM_ANALISE } from './pre-validacao';
import { PreValidacaoService, type FotoComToken } from './pre-validacao.service';

const AGORA = new Date('2026-11-29T12:00:00Z');
const VEICULO = 'c1000000-0000-4000-8000-000000000001';
const EXIGIDA = '7f000000-0000-4000-8000-000000000001';
const CK = 'cc000000-0000-4000-8000-000000000001';

const usuario = (id = 'u1') => ({ tipo: 'pessoa', usuarioId: id, logtoId: id }) as Autenticado;
const arquivo = (texto: string, mimetype = 'image/jpeg') => {
  const buffer = Buffer.from(texto);
  return { buffer, mimetype, size: buffer.length };
};
const sha = (texto: string) => createHash('sha256').update(texto).digest('hex');

describe('PreValidacaoService', () => {
  let visao: ClienteVisaoFalso;
  let repo: PreValidacaoRepositorioFalso;
  let validacao: ValidacaoFotosRepositorioFalso;
  const criar = (ativa = true, cliente: ClienteVisao = visao) =>
    new PreValidacaoService(
      repo,
      validacao,
      cliente,
      configTeste({ VALIDACAO_IA_ATIVA: ativa ? '1' : '0' }),
    );

  beforeEach(() => {
    visao = new ClienteVisaoFalso();
    repo = new PreValidacaoRepositorioFalso();
    validacao = new ValidacaoFotosRepositorioFalso();
    repo.fotosExigidas.set(EXIGIDA, 'frente');
    repo.veiculos.set(VEICULO, { placa: 'ABC1D23', kmAnterior: 10_000, repetida: false });
  });
  afterEach(() => vi.useRealTimers());

  it('aprovada: sem motivo, com token; a posição vem da foto exigida', async () => {
    visao.programar('frente-ok', analiseVeiculo('ABC-1D23'));
    const r = await criar().preValidar(
      arquivo('frente-ok'),
      { fotoExigidaId: EXIGIDA, veiculoId: VEICULO },
      usuario(),
      AGORA,
    );
    expect(r).toMatchObject({ situacao: 'aprovada', motivo: null, dicas: [] });
    expect(r.validacaoToken).toMatch(/^[\w-]+\.[\w-]+$/);
    expect(visao.chamadas).toHaveLength(1);
  });

  it('reprovada: motivo e dica em pt-BR (foto sem veículo, placa de outro)', async () => {
    visao.programar('chao', analiseVazia()).programar('outro', analiseVeiculo('XYZ9Z99'));
    const s = criar();
    expect(
      await s.preValidar(arquivo('chao'), { posicao: 'traseira' }, usuario(), AGORA),
    ).toMatchObject({
      situacao: 'reprovada',
      motivo: 'O veículo não apareceu na foto.',
      dicas: ['Enquadre a traseira inteira, com a placa.'],
      validacaoToken: expect.any(String),
    });
    expect(
      await s.preValidar(
        arquivo('outro'),
        { posicao: 'frente', veiculoId: VEICULO },
        usuario(),
        AGORA,
      ),
    ).toMatchObject({ situacao: 'reprovada', motivo: 'A placa não é a deste veículo.' });
  });

  it('foto igual à do último checklist do veículo é reprovada', async () => {
    repo.veiculos.set(VEICULO, {
      placa: 'ABC1D23',
      kmAnterior: 10_000,
      repetida: false,
      shas: [sha('velha')],
    });
    visao.programar('velha', analiseVeiculo('ABC1D23'));
    const r = await criar().preValidar(
      arquivo('velha'),
      { posicao: 'frente', veiculoId: VEICULO },
      usuario(),
      AGORA,
    );
    expect(r.motivo).toBe('Esta foto é igual a uma já enviada.');
  });

  it('IA desligada: indefinida, sem chamar o Rekognition', async () => {
    const r = await criar(false).preValidar(arquivo('x'), { posicao: 'frente' }, usuario(), AGORA);
    expect(r).toEqual({
      situacao: 'indefinida',
      motivo: TEXTO_IA_DESLIGADA,
      dicas: [],
      validacaoToken: null,
    });
    expect(visao.chamadas).toHaveLength(0);
  });

  it('timeout de 8 s e erro do Rekognition viram indefinida', async () => {
    vi.useFakeTimers();
    const lento = { analisar: () => new Promise<AnaliseFoto>(() => {}) } as ClienteVisao;
    const pendente = criar(true, lento).preValidar(
      arquivo('x'),
      { posicao: 'frente' },
      usuario(),
      AGORA,
    );
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await pendente).toMatchObject({ situacao: 'indefinida', motivo: TEXTO_SEM_ANALISE });
    vi.useRealTimers();

    visao.falhas = 1;
    expect(
      await criar().preValidar(arquivo('x'), { posicao: 'frente' }, usuario(), AGORA),
    ).toMatchObject({ situacao: 'indefinida', validacaoToken: null });
  });

  it('formato sem análise (WebP) é indefinida; sem arquivo é 400; ids desconhecidos são 404', async () => {
    const s = criar();
    expect(
      await s.preValidar(arquivo('x', 'image/webp'), { posicao: 'frente' }, usuario(), AGORA),
    ).toMatchObject({ situacao: 'indefinida' });
    await expect(s.preValidar(undefined, { posicao: 'frente' }, usuario())).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      s.preValidar(arquivo('x'), { fotoExigidaId: VEICULO }, usuario()),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      s.preValidar(arquivo('x'), { posicao: 'frente', veiculoId: EXIGIDA }, usuario()),
    ).rejects.toMatchObject({ status: 404 });
  });

  it(`429 depois de ${LIMITE_POR_MINUTO} chamadas no minuto, por usuário`, async () => {
    const s = criar(false);
    for (let i = 0; i < LIMITE_POR_MINUTO; i++) {
      await s.preValidar(arquivo('x'), { posicao: 'frente' }, usuario('a'));
    }
    const erro = await s
      .preValidar(arquivo('x'), { posicao: 'frente' }, usuario('a'))
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(HttpException);
    expect((erro as HttpException).getStatus()).toBe(429);
    expect((erro as HttpException).message).toMatch(/Espere um minuto/);
    // outro usuário não é afetado
    await expect(
      s.preValidar(arquivo('x'), { posicao: 'frente' }, usuario('b')),
    ).resolves.toBeTruthy();
  });

  describe('aplicarTokens (envio final)', () => {
    async function tokenDe(texto: string, posicao: string, analise: AnaliseFoto) {
      visao.programar(texto, analise);
      const r = await criar().preValidar(
        arquivo(texto),
        { posicao, veiculoId: VEICULO },
        usuario(),
        AGORA,
      );
      return r.validacaoToken!;
    }
    const fotoGravada = (texto: string, posicao: string, token?: string): FotoComToken => {
      const f = validacao.addFoto(CK, posicao, { sha256: sha(texto) });
      return { ...f, validacaoToken: token };
    };

    beforeEach(() => {
      validacao.addChecklist({ id: CK, km: 10_200 });
    });

    it('token válido grava a validação sem chamar o Rekognition de novo', async () => {
      const token = await tokenDe('frente-ok', 'frente', analiseVeiculo('ABC1D23'));
      visao.chamadas.length = 0;
      const foto = fotoGravada('frente-ok', 'frente', token);
      expect(await criar().aplicarTokens([foto], AGORA)).toBe(1);
      expect(visao.chamadas).toHaveLength(0);
      expect(validacao.foto(foto.id)).toMatchObject({
        validacaoIa: 'aprovada',
        motivo: 'ok',
        detalhe: { placa_lida: 'ABC1D23', provedor: 'rekognition', sha256: sha('frente-ok') },
      });
    });

    it('token de outro arquivo é recusado: a foto fica pendente para o worker', async () => {
      const token = await tokenDe('frente-ok', 'frente', analiseVeiculo('ABC1D23'));
      const foto = fotoGravada('outra-foto', 'frente', token);
      const semToken = fotoGravada('sem-token', 'traseira');
      expect(await criar().aplicarTokens([foto, semToken], AGORA)).toBe(0);
      expect(validacao.foto(foto.id).validacaoIa).toBe('pendente');
      expect(validacao.foto(semToken.id).validacaoIa).toBe('pendente');
    });

    it('reprovada e usada assim mesmo vira alerta; o km do checklist entra na regra', async () => {
      const chao = await tokenDe('chao', 'traseira', analiseVazia());
      const painel = await tokenDe('painel', 'painel_hodometro', analisePainel('15.000'));
      const a = fotoGravada('chao', 'traseira', chao);
      const b = fotoGravada('painel', 'painel_hodometro', painel);
      expect(await criar().aplicarTokens([a, b], AGORA)).toBe(2);
      expect(validacao.foto(a.id)).toMatchObject({
        validacaoIa: 'alerta',
        detalhe: { motivos: [{ codigo: 'usada_reprovada' }, { codigo: 'sem_veiculo' }] },
      });
      // km lido 15.000 x informado 10.200: diverge
      expect(validacao.foto(b.id)).toMatchObject({
        validacaoIa: 'alerta',
        detalhe: { km_lido: 15_000, motivos: [{ codigo: 'km_divergente' }] },
      });
    });

    it('erro ao gravar não derruba o envio; checklist sumido não aplica', async () => {
      const token = await tokenDe('frente-ok', 'frente', analiseVeiculo('ABC1D23'));
      const foto = fotoGravada('frente-ok', 'frente', token);
      vi.spyOn(validacao, 'gravarResultado').mockRejectedValueOnce(new Error('db'));
      expect(await criar().aplicarTokens([foto], AGORA)).toBe(0);
      expect(await criar().aplicarTokens([{ ...foto, checklistId: 'outro' }], AGORA)).toBe(0);
    });
  });
});
