import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { obterFotoAnterior } from '@/lib/dados';
import { VisorCamera } from './visor-camera';

const gps = 'GPS ok · 28/11 07:42';

describe('VisorCamera', () => {
  it('captura: moldura tracejada com a foto da semana anterior ao fundo', async () => {
    const anterior = await obterFotoAnterior('QBX4F21', 'frente');
    const html = renderToStaticMarkup(
      <VisorCamera estado="captura" titulo="Frente" painel={false} anterior={anterior} gps={gps} />,
    );
    expect(html).toContain('border-dashed');
    expect(html).toContain('foto de 21/11 ao fundo');
    expect(html).toContain('opacity-35');
    expect(html).toContain('sobre a foto de 21/11');
  });

  it('sem foto anterior mostra só a moldura', () => {
    const html = renderToStaticMarkup(
      <VisorCamera estado="captura" titulo="Frente" painel={false} anterior={null} gps={gps} />,
    );
    expect(html).toContain('border-dashed');
    expect(html).not.toContain('ao fundo');
  });

  it('foto tremida aparece borrada; painel usa o contorno do mostrador', () => {
    const html = renderToStaticMarkup(
      <VisorCamera estado="tremida" titulo="Painel e hodômetro" painel anterior={null} gps={gps} />,
    );
    expect(html).toContain('blur-[5px]');
    expect(html).toContain('<circle cx="80"');
    expect(html).not.toContain('border-dashed');
  });

  it('ao vivo: o <video> fica dentro da moldura, com o contorno ao fundo', () => {
    const html = renderToStaticMarkup(
      <VisorCamera
        estado="ao_vivo"
        titulo="Frente"
        painel={false}
        anterior={null}
        gps={gps}
        video={<video data-teste="camera" />}
      />,
    );
    expect(html).toContain('data-teste="camera"');
    expect(html).toContain('border-dashed');
    expect(html).toContain('Câmera do app: enquadre frente');
  });

  it('foto tirada mostra a miniatura', () => {
    const html = renderToStaticMarkup(
      <VisorCamera
        estado="boa"
        titulo="Frente"
        painel={false}
        anterior={null}
        gps={gps}
        foto="blob:x"
      />,
    );
    expect(html).toContain('src="blob:x"');
    expect(html).toContain('Foto tirada: frente');
  });
});
