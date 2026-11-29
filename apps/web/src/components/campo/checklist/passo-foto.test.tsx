import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MODELO } from '@/lib/campo/checklist/__fixtures__/modelo';
import { BarraProgresso, PassoFoto, TEXTO_FALLBACK } from './passo-foto';

const nada = () => undefined;

describe('PassoFoto', () => {
  it('Foto n de total, rótulo e instrução do modelo; câmera abrindo', () => {
    const html = renderToStaticMarkup(
      <PassoFoto foto={MODELO.fotos[1]!} indice={1} total={3} onPronta={nada} onVoltar={nada} />,
    );
    expect(html).toContain('Foto 2 de 3');
    expect(html).toContain('Traseira');
    expect(html).toContain('Pegue a traseira.');
    expect(html).toContain('border-dashed');
    expect(html).toContain('Voltar');
    expect(html).not.toContain('Usar foto e seguir');
  });

  it('foto já tirada: revisar com "Usar foto e seguir" e "Tirar de novo"', () => {
    const capturada = {
      posicao: 'frente',
      blob: new Blob(['x'], { type: 'image/jpeg' }),
      sha256: 'a'.repeat(64),
      mimetype: 'image/jpeg',
      capturadaEm: '2026-11-25T14:00:00.000Z',
      latitude: null,
      longitude: null,
    };
    const html = renderToStaticMarkup(
      <PassoFoto
        foto={MODELO.fotos[0]!}
        indice={0}
        total={3}
        capturada={capturada}
        onPronta={nada}
      />,
    );
    expect(html).toContain('Usar foto e seguir');
    expect(html).toContain('Tirar de novo');
    expect(html).toContain('Foto tirada: frente');
  });

  it('barra de progresso e texto do fallback', () => {
    const html = renderToStaticMarkup(<BarraProgresso atual={2} total={5} />);
    expect(html).toContain('aria-valuenow="2"');
    expect(html.match(/bg-primary/g)).toHaveLength(2);
    expect(TEXTO_FALLBACK).toBe(
      'Não conseguimos abrir a câmera. Toque para usar a câmera do celular.',
    );
  });
});
