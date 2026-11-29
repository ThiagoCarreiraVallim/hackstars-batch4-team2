// Render da câmera em tela cheia (#86) sem DOM (renderToStaticMarkup). Fotos sintéticas.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MODELO } from '@/lib/campo/checklist/__fixtures__/modelo';
import type { PreValidacao } from '@/lib/campo/checklist/pre-validacao';
import type { FotoCapturada } from '@/lib/campo/checklist/rascunho';
import {
  BarraProgresso,
  CameraChecklist,
  MolduraGuia,
  TEXTO_FALLBACK,
  TelaCamera,
  textoDoStatus,
  type TelaCameraProps,
} from './camera-checklist';

const nada = () => undefined;
const CINCO = [
  {
    id: null,
    posicao: 'frente',
    rotulo: 'Frente do veículo',
    instrucao: 'Pegue a frente inteira.',
    obrigatoria: true,
    ordem: 1,
  },
  {
    id: null,
    posicao: 'traseira',
    rotulo: 'Traseira',
    instrucao: 'x',
    obrigatoria: true,
    ordem: 2,
  },
  {
    id: null,
    posicao: 'lateral_direita',
    rotulo: 'Lateral direita',
    instrucao: 'x',
    obrigatoria: true,
    ordem: 3,
  },
  {
    id: null,
    posicao: 'lateral_esquerda',
    rotulo: 'Lateral esquerda',
    instrucao: 'x',
    obrigatoria: true,
    ordem: 4,
  },
  {
    id: null,
    posicao: 'painel_hodometro',
    rotulo: 'Painel',
    instrucao: 'x',
    obrigatoria: true,
    ordem: 5,
  },
];
const foto = (situacao: PreValidacao['situacao']): FotoCapturada => ({
  posicao: 'frente',
  blob: new Blob(['x'], { type: 'image/jpeg' }),
  sha256: 'a'.repeat(64),
  mimetype: 'image/jpeg',
  capturadaEm: '2026-11-29T12:00:00.000Z',
  latitude: null,
  longitude: null,
  validacao: { situacao, token: null },
});

const tela = (over: Partial<TelaCameraProps> = {}) =>
  renderToStaticMarkup(
    <TelaCamera
      foto={CINCO[0]!}
      indice={0}
      total={5}
      feitas={0}
      fase="camera"
      modo="ao_vivo"
      resultado={null}
      podeUsarAssimMesmo={false}
      lanterna={null}
      previaUrl={null}
      miniaturas={CINCO.map((f) => ({ posicao: f.posicao, rotulo: f.rotulo }))}
      onCapturar={nada}
      onArquivo={nada}
      onTirarDeNovo={nada}
      onUsarAssimMesmo={nada}
      onLanterna={nada}
      onAbrir={nada}
      onFechar={nada}
      {...over}
    />,
  );

describe('TelaCamera', () => {
  it('tela cheia (fixed inset-0, 100dvh, fundo preto, safe-area) com "1 de 5" e botão de 72 px', () => {
    const html = tela();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toMatch(/class="fixed inset-0 z-50 flex h-dvh[^"]*bg-black/);
    expect(html).toContain('env(safe-area-inset-top)');
    expect(html).toContain('Frente do veículo · <span class="tabular-nums">1 de 5</span>');
    expect(html).toMatch(/aria-label="Tirar foto"[^>]*class="[^"]*size-18/);
    expect(html).toMatch(/aria-label="Fechar câmera"[^>]*class="[^"]*size-11/);
    expect(html).toContain('aria-valuenow="0"');
    expect(html).toContain('data-moldura="veiculo"');
    expect(html).toContain('Pegue a frente inteira.');
    // sem suporte a torch, sem botão de lanterna
    expect(html).not.toContain('lanterna');
  });

  it('lanterna aparece só se o aparelho suportar', () => {
    expect(tela({ lanterna: false })).toContain('aria-label="Ligar lanterna"');
    expect(tela({ lanterna: true })).toContain('aria-label="Desligar lanterna"');
  });

  it('analisando: imagem congelada, "Analisando foto…" visível e em aria-live, captura travada', () => {
    const html = tela({ fase: 'analisando', previaUrl: 'blob:foto' });
    expect(html).toContain('src="blob:foto"');
    expect(html).toContain('animate-spin');
    expect(html.match(/Analisando foto…/g)).toHaveLength(2);
    expect(html).toContain('aria-live="polite"');
    expect(html).toMatch(/aria-label="Tirar foto"[^>]*disabled/);
    expect(html).not.toContain('data-moldura');
    // toque antes de a foto congelar também mostra a análise
    expect(tela({ congelando: true })).toContain('Analisando foto…');
  });

  it('aprovada: selo verde "Foto aprovada"', () => {
    const html = tela({ fase: 'aprovada', previaUrl: 'blob:foto' });
    expect(html).toMatch(/bg-ok[^"]*"><svg[^]*Foto aprovada/);
  });

  it('reprovada: motivo e dicas com "Tirar de novo"; "Usar assim mesmo" só a partir da 2ª', () => {
    const resultado: PreValidacao = {
      situacao: 'reprovada',
      motivo: 'Foto escura.',
      dicas: ['Acenda a luz ou chegue mais perto.'],
      token: 't',
    };
    const primeira = tela({ fase: 'reprovada', resultado });
    expect(primeira).toContain('Foto reprovada');
    expect(primeira).toContain('bg-critico');
    expect(primeira).toContain('Foto escura.');
    expect(primeira).toContain('Acenda a luz ou chegue mais perto.');
    expect(primeira).toContain('Tirar de novo');
    expect(primeira).not.toContain('Usar assim mesmo');
    expect(primeira).not.toContain('aria-label="Tirar foto"');
    expect(tela({ fase: 'reprovada', resultado, podeUsarAssimMesmo: true })).toContain(
      'Usar assim mesmo',
    );
  });

  it('indefinida: "Vamos conferir depois" com o motivo', () => {
    const html = tela({
      fase: 'indefinida',
      resultado: { situacao: 'indefinida', motivo: 'Sem internet agora.', dicas: [], token: null },
    });
    expect(html).toContain('Vamos conferir depois');
    expect(html).toContain('Sem internet agora.');
  });

  it('sem câmera: fallback com input capture=environment e o mesmo botão de 72 px', () => {
    const html = tela({ modo: 'fallback' });
    expect(html).toContain(TEXTO_FALLBACK);
    expect(html).toMatch(/<input type="file" accept="image\/\*" capture="environment"/);
    expect(html).toMatch(/<label aria-label="Tirar foto"[^>]*class="[^"]*size-18/);
    expect(html).not.toContain('data-moldura');
  });

  it('miniaturas com status (✓, ⚠, relógio) e a atual marcada', () => {
    const html = tela({
      indice: 1,
      miniaturas: [
        { posicao: 'frente', rotulo: 'Frente', foto: foto('aprovada') },
        { posicao: 'traseira', rotulo: 'Traseira', foto: foto('reprovada') },
        { posicao: 'painel', rotulo: 'Painel', foto: foto('indefinida') },
        { posicao: 'pneu', rotulo: 'Pneu' },
      ],
    });
    expect(html).toContain('aria-label="Frente: aprovada. Tocar para refazer"');
    expect(html).toContain('aria-label="Traseira: para a gestão conferir. Tocar para refazer"');
    expect(html).toContain('aria-label="Painel: vamos conferir depois. Tocar para refazer"');
    expect(html).toContain('aria-label="Pneu: falta tirar"');
    expect(html).toMatch(/aria-current="step"[^>]*>/);
    expect(html).toContain('bg-ok');
    expect(html).toContain('bg-atencao');
    expect(html).toContain('bg-info');
  });

  it('texto do aria-live por fase', () => {
    expect(textoDoStatus('camera', false, null)).toBe('');
    expect(
      textoDoStatus('reprovada', false, {
        situacao: 'reprovada',
        motivo: 'Escura.',
        dicas: [],
        token: null,
      }),
    ).toBe('Foto reprovada. Escura.');
  });
});

describe('MolduraGuia e BarraProgresso', () => {
  it('formato pelo tipo de foto', () => {
    expect(renderToStaticMarkup(<MolduraGuia tipo="pneu" />)).toContain('rounded-full');
    expect(renderToStaticMarkup(<MolduraGuia tipo="placa" />)).toContain('aspect-[3/1]');
    expect(renderToStaticMarkup(<MolduraGuia tipo="painel" />)).toContain('<circle');
    expect(renderToStaticMarkup(<MolduraGuia tipo="livre" />)).not.toContain('<svg');
  });

  it('barra com as fotos feitas', () => {
    const html = renderToStaticMarkup(<BarraProgresso feitas={2} total={5} />);
    expect(html).toContain('aria-label="2 de 5 fotos"');
    expect(html.match(/bg-primary/g)).toHaveLength(2);
  });
});

describe('CameraChecklist', () => {
  it('abre na primeira foto que falta, câmera iniciando (stream abre no efeito)', () => {
    const html = renderToStaticMarkup(
      <CameraChecklist
        fotos={MODELO.fotos}
        veiculoId="v1"
        inicial={{ frente: { ...foto('aprovada'), posicao: 'frente' } }}
        onFechar={nada}
        onConcluir={nada}
      />,
    );
    expect(html).toContain('Traseira · <span class="tabular-nums">2 de 3</span>');
    expect(html).toContain('aria-valuenow="1"');
    expect(html).toContain('<video');
    expect(html).toContain('playsInline');
    expect(html).toMatch(/aria-label="Tirar foto"[^>]*disabled/);
  });
});
