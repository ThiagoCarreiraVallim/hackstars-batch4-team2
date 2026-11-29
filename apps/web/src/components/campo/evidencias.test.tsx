import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA } from '@/lib/campo/__fixtures__/campo';
import { Evidencias, type EvidenciaAnexada } from './evidencias';

const item = (n: number, nome: string, tipo: string): EvidenciaAnexada => ({
  id: `ev-${n}`,
  arquivo: new File(['conteudo sintetico'], nome, { type: tipo }),
  sha256: `${n}`.repeat(64),
  em: AGORA,
});

const render = (props: Partial<Parameters<typeof Evidencias>[0]> = {}) =>
  renderToStaticMarkup(
    <Evidencias
      categoria="Freio"
      itens={[]}
      onAdicionar={() => {}}
      onRemover={() => {}}
      {...props}
    />,
  );

describe('Evidencias', () => {
  it('marca obrigatória em Pneu, Lataria e Vidro e recomendada nas outras', () => {
    expect(render({ categoria: 'Pneu' })).toContain('obrigatória para Pneu');
    expect(render({ categoria: 'Vidro' })).toContain('data-variant="critico"');
    const freio = render();
    expect(freio).toContain('recomendada');
    expect(freio).toContain('data-variant="neutro"');
    expect(freio).not.toContain('obrigatória');
  });

  it('tem os três botões com accept e câmera traseira', () => {
    const html = render();
    expect(html).toContain('+ Foto');
    expect(html).toContain('+ Vídeo');
    expect(html).toContain('+ Documento');
    expect(html).toMatch(/accept="image\/\*" capture="environment"/);
    expect(html).toMatch(/accept="video\/\*" capture="environment"/);
    expect(html).toMatch(/accept="application\/pdf,image\/\*"(?![^>]*capture)/);
    expect(html.match(/min-h-11/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain('disabled=""');
  });

  it('lista os arquivos com código curto, hora e Remover', () => {
    const html = render({
      itens: [item(1, 'pneu.jpg', 'image/jpeg'), item(2, 'laudo.pdf', 'application/pdf')],
    });
    expect(html).toContain('pneu.jpg');
    expect(html).toContain('Código 1111111111… · 10:00');
    expect(html).toContain('laudo.pdf');
    expect(html).toContain('aria-label="Remover laudo.pdf"');
    expect(html).toContain('lucide-file-text');
    expect(html).toContain('2/5');
  });

  it('trava os botões com 5 arquivos e mostra erro e cálculo', () => {
    const cinco = [1, 2, 3, 4, 5].map((n) => item(n, `v${n}.mp4`, 'video/mp4'));
    const html = render({ itens: cinco, erro: 'Máximo de 5 evidências.', ocupado: true });
    expect(html.match(/disabled=""/g)).toHaveLength(3);
    expect(html).toContain('Máximo de 5 evidências.');
    expect(html).toContain('Calculando o código do arquivo…');
    expect(html).toContain('lucide-video');
  });
});
