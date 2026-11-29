// Máquina de estados da câmera em tela cheia (#86). Fotos sintéticas (blob de texto).
import { describe, expect, it } from 'vitest';
import { MODELO } from './__fixtures__/modelo';
import {
  RESTRICOES_CAMERA,
  iniciarCaptura,
  molduraDaFoto,
  podeUsarAssimMesmo,
  proximaFaltando,
  reduzirCaptura,
  resumoFotos,
  statusMiniatura,
  type EstadoCaptura,
  type EventoCaptura,
} from './captura';
import type { PreValidacao } from './pre-validacao';
import type { FotoCapturada } from './rascunho';

const POSICOES = ['frente', 'traseira', 'painel_hodometro'];
let seq = 0;
const foto = (posicao = 'x'): FotoCapturada => ({
  posicao,
  blob: new Blob([`foto-${++seq}`], { type: 'image/jpeg' }),
  sha256: String(seq).padStart(64, '0'),
  mimetype: 'image/jpeg',
  capturadaEm: '2026-11-29T12:00:00.000Z',
  latitude: null,
  longitude: null,
});
const resultado = (
  situacao: PreValidacao['situacao'],
  token: string | null = 'tok',
): PreValidacao => ({
  situacao,
  motivo: situacao === 'reprovada' ? 'Foto escura.' : null,
  dicas: situacao === 'reprovada' ? ['Acenda a luz ou chegue mais perto.'] : [],
  token: situacao === 'indefinida' ? null : token,
});

const aplicar = (e: EstadoCaptura, ...eventos: EventoCaptura[]) =>
  eventos.reduce(reduzirCaptura, e);

/** Tira a foto da posição atual e devolve o estado já analisado. */
function tirar(e: EstadoCaptura, situacao: PreValidacao['situacao']) {
  const f = foto();
  const analisando = reduzirCaptura(e, { tipo: 'capturou', foto: f });
  expect(analisando.fase).toBe('analisando');
  return reduzirCaptura(analisando, {
    tipo: 'analisou',
    sha256: f.sha256,
    resultado: resultado(situacao),
  });
}

describe('máquina de estados da captura', () => {
  it('capturando → analisando → aprovada → próxima, sem fechar a câmera', () => {
    let e = iniciarCaptura(POSICOES);
    expect(e).toMatchObject({ indice: 0, fase: 'camera' });
    e = tirar(e, 'aprovada');
    expect(e.fase).toBe('aprovada');
    expect(e.fotos.frente!.validacao).toEqual({ situacao: 'aprovada', token: 'tok' });
    expect(e.previa?.posicao).toBe('frente');
    e = reduzirCaptura(e, { tipo: 'avancar' });
    expect(e).toMatchObject({ indice: 1, fase: 'camera', previa: null, resultado: null });
  });

  it('reprovada: mostra o motivo, "Tirar de novo" volta para a câmera; "Usar assim mesmo" só na 2ª', () => {
    let e = tirar(iniciarCaptura(POSICOES), 'reprovada');
    expect(e).toMatchObject({ fase: 'reprovada', reprovadas: 1 });
    expect(e.resultado?.motivo).toBe('Foto escura.');
    expect(e.fotos.frente).toBeUndefined();
    expect(podeUsarAssimMesmo(e)).toBe(false);
    expect(reduzirCaptura(e, { tipo: 'usar_assim_mesmo' })).toBe(e);
    expect(reduzirCaptura(e, { tipo: 'avancar' })).toBe(e);

    e = reduzirCaptura(e, { tipo: 'tirar_de_novo' });
    expect(e).toMatchObject({ fase: 'camera', indice: 0, previa: null });
    e = tirar(e, 'reprovada');
    expect(e.tentativas.frente).toBe(2);
    expect(podeUsarAssimMesmo(e)).toBe(true);
    e = reduzirCaptura(e, { tipo: 'usar_assim_mesmo' });
    expect(e.fotos.frente!.validacao).toEqual({
      situacao: 'reprovada',
      token: 'tok',
      usadaAssimMesmo: true,
    });
    expect(e).toMatchObject({ indice: 1, fase: 'camera', reprovadas: 2 });
  });

  it('indefinida (sem rede, IA desligada) aceita a foto e segue; a última conclui', () => {
    let e = iniciarCaptura(POSICOES);
    e = reduzirCaptura(tirar(e, 'indefinida'), { tipo: 'avancar' });
    expect(e.fotos.frente!.validacao).toEqual({ situacao: 'indefinida', token: null });
    e = reduzirCaptura(tirar(e, 'aprovada'), { tipo: 'avancar' });
    e = tirar(e, 'aprovada');
    expect(e.fase).toBe('aprovada');
    e = reduzirCaptura(e, { tipo: 'avancar' });
    expect(e.fase).toBe('concluida');
    expect(Object.keys(e.fotos)).toEqual(POSICOES);
  });

  it('miniatura abre a foto para refazer; depois volta para a que falta', () => {
    let e = iniciarCaptura(POSICOES);
    e = reduzirCaptura(tirar(e, 'aprovada'), { tipo: 'avancar' });
    e = reduzirCaptura(e, { tipo: 'abrir', indice: 0 });
    expect(e).toMatchObject({ indice: 0, fase: 'camera' });
    e = reduzirCaptura(tirar(e, 'aprovada'), { tipo: 'avancar' });
    expect(e.indice).toBe(1);
    expect(reduzirCaptura(e, { tipo: 'abrir', indice: 9 })).toBe(e);
  });

  it('ignora toque duplo e resultado atrasado de outra foto', () => {
    const e = iniciarCaptura(POSICOES);
    const f = foto();
    const analisando = reduzirCaptura(e, { tipo: 'capturou', foto: f });
    expect(reduzirCaptura(analisando, { tipo: 'capturou', foto: foto() })).toBe(analisando);
    expect(reduzirCaptura(analisando, { tipo: 'abrir', indice: 2 })).toBe(analisando);
    expect(reduzirCaptura(analisando, { tipo: 'tirar_de_novo' })).toBe(analisando);
    expect(
      reduzirCaptura(analisando, {
        tipo: 'analisou',
        sha256: 'outro',
        resultado: resultado('aprovada'),
      }),
    ).toBe(analisando);
    expect(
      aplicar(e, { tipo: 'analisou', sha256: f.sha256, resultado: resultado('aprovada') }),
    ).toBe(e);
  });

  it('começa na primeira foto que falta; proximaFaltando dá a volta', () => {
    const fotos = { frente: foto('frente') };
    expect(iniciarCaptura(POSICOES, fotos).indice).toBe(1);
    expect(iniciarCaptura(POSICOES, fotos, 0).indice).toBe(0);
    expect(proximaFaltando({ posicoes: POSICOES, indice: 2, fotos })).toBe(1);
    expect(
      proximaFaltando({
        posicoes: ['a'],
        indice: 0,
        fotos: { a: foto('a') },
      }),
    ).toBeNull();
  });
});

describe('resumo, miniaturas e moldura', () => {
  const com = (situacao?: PreValidacao['situacao']) => ({
    ...foto(),
    ...(situacao ? { validacao: { situacao, token: null } } : {}),
  });

  it('"N de M fotos aprovadas" com as que ficam para conferir e as que faltam', () => {
    expect(resumoFotos({}, MODELO)).toBe('0 de 3 fotos aprovadas · faltam 3');
    expect(
      resumoFotos(
        { frente: com('aprovada'), traseira: com('aprovada'), painel_hodometro: com('aprovada') },
        MODELO,
      ),
    ).toBe('3 de 3 fotos aprovadas');
    expect(resumoFotos({ frente: com('aprovada'), traseira: com('indefinida') }, MODELO)).toBe(
      '1 de 3 fotos aprovadas · 1 para conferir depois · falta 1',
    );
    expect(resumoFotos({ frente: com('aprovada') }, { fotos: [MODELO.fotos[0]!] })).toBe(
      '1 de 1 foto aprovada',
    );
  });

  it('status da miniatura: ✓, ⚠ e relógio', () => {
    expect(statusMiniatura(undefined)).toBe('vazia');
    expect(statusMiniatura(com('aprovada'))).toBe('aprovada');
    expect(statusMiniatura(com('reprovada'))).toBe('atencao');
    expect(statusMiniatura(com('indefinida'))).toBe('conferir');
    expect(statusMiniatura(com())).toBe('conferir');
  });

  it('moldura pelo tipo de foto e câmera traseira até 1920 px', () => {
    expect(molduraDaFoto('frente')).toBe('veiculo');
    expect(molduraDaFoto('lateral_esquerda')).toBe('veiculo');
    expect(molduraDaFoto('painel_hodometro')).toBe('painel');
    expect(molduraDaFoto('pneu_dianteiro')).toBe('pneu');
    expect(molduraDaFoto('placa_traseira')).toBe('placa');
    expect(molduraDaFoto('chave_reserva')).toBe('livre');
    expect(RESTRICOES_CAMERA.video).toMatchObject({
      facingMode: { ideal: 'environment' },
      width: { max: 1920 },
    });
  });
});
