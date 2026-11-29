import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MODELO, VEICULO } from '@/lib/campo/checklist/__fixtures__/modelo';
import { VALIDACAO_53 } from '@/lib/campo/checklist/__fixtures__/validacao';
import { novoRascunho } from '@/lib/campo/checklist/rascunho';
import type { SituacaoSemana } from '@/lib/campo/checklist/semana';
import { validacaoSchema } from '@/lib/campo/checklist/validacao';

vi.mock('@/lib/campo/checklist/acoes', () => ({
  acaoValidacao: vi.fn(),
  acaoRefazerFoto: vi.fn(),
  acaoEscolherKm: vi.fn(),
}));
const { EtapaFotos, FluxoChecklist, Resultado, Revisar } = await import('./fluxo-checklist');

const AGORA = new Date('2026-11-25T14:00:00Z');
const situacao = (status: SituacaoSemana['status']): SituacaoSemana => ({
  veiculoId: VEICULO.id,
  placa: VEICULO.placa,
  modelo: VEICULO.modelo,
  usuarios: [],
  status,
  prazo: new Date('2026-11-27T21:00:00Z'),
  ultimoChecklistEm: null,
  aprovacaoAte: null,
  recusa: null,
});
const fluxo = (s: SituacaoSemana['status']) =>
  renderToStaticMarkup(
    <FluxoChecklist
      veiculo={VEICULO}
      modelo={MODELO}
      situacao={situacao(s)}
      agora={AGORA}
      condutorId={null}
    />,
  );

describe('FluxoChecklist', () => {
  it('entrada: ação certa por situação', () => {
    expect(fluxo('pendente')).toContain('Fazer checklist agora');
    expect(fluxo('bloqueado')).toContain('Fazer checklist e liberar');
    expect(fluxo('entregue')).toContain('Fazer outro checklist');
    const a = fluxo('em_aprovacao');
    expect(a).toContain('Atualizar');
    expect(a).not.toContain('Fazer checklist');
  });

  it('revisar: resumo, erros e "Enviando…" desabilitado', () => {
    const r = {
      ...novoRascunho(VEICULO.id),
      km: '18300',
      respostas: { luz_alerta: 'sim' as const },
      itensNok: ['buzina'],
    };
    const html = renderToStaticMarkup(
      <Revisar
        rascunho={r}
        modelo={MODELO}
        erros={[{ campo: 'foto_frente', mensagem: 'Tire a foto: Frente.' }]}
        enviando
        erroEnvio="Não foi possível falar com o servidor. Tente de novo."
        onEnviar={() => undefined}
        onVoltar={() => undefined}
      />,
    );
    expect(html).toContain('18.300 km');
    expect(html).toContain('Luz de alerta acesa no painel?');
    expect(html).toContain('Buzina');
    expect(html).toContain('Tire a foto: Frente.');
    expect(html).toMatch(/disabled=""[^>]*>Enviando…/);
    expect(html).toContain('Não foi possível falar com o servidor.');
    expect(html).toContain('0 de 3 fotos aprovadas · faltam 3');
  });

  it('#86: etapa das fotos com resumo e câmera em tela cheia por cima', () => {
    const foto = {
      posicao: 'frente',
      blob: new Blob(['x'], { type: 'image/jpeg' }),
      sha256: 'a'.repeat(64),
      mimetype: 'image/jpeg',
      capturadaEm: '2026-11-25T14:00:00.000Z',
      latitude: null,
      longitude: null,
      validacao: { situacao: 'aprovada' as const, token: 't' },
    };
    const r = { ...novoRascunho(VEICULO.id), fotos: { frente: foto } };
    const props = {
      rascunho: r,
      modelo: MODELO,
      veiculoId: VEICULO.id,
      indiceInicial: 1,
      onAbrir: () => undefined,
      onCamera: () => undefined,
      onSeguir: () => undefined,
      onVoltar: () => undefined,
    };
    const fechada = renderToStaticMarkup(<EtapaFotos {...props} cameraAberta={false} />);
    expect(fechada).toContain('1 de 3 fotos aprovadas · faltam 2');
    expect(fechada).toContain('Continuar fotos');
    expect(fechada).toContain('aria-label="Frente: aprovada"');
    expect(fechada).not.toContain('role="dialog"');
    const aberta = renderToStaticMarkup(<EtapaFotos {...props} cameraAberta />);
    expect(aberta).toContain('role="dialog"');
    expect(aberta).toContain('Traseira · <span class="tabular-nums">2 de 3</span>');

    const completo = {
      ...r,
      fotos: { frente: foto, traseira: foto, painel_hodometro: foto },
    };
    const pronta = renderToStaticMarkup(
      <EtapaFotos {...props} rascunho={completo} cameraAberta={false} />,
    );
    expect(pronta).toContain('3 de 3 fotos aprovadas');
    expect(pronta).toContain('Continuar');
    expect(pronta).not.toContain('Continuar fotos');
  });

  it('resultado: enviado, chamados com protocolo e validação; em aprovação âmbar', () => {
    const r = { ...novoRascunho(VEICULO.id), km: '18300' };
    const enviado = {
      ok: true as const,
      id: 'ck',
      liberacao: null,
      chamados_abertos: [
        { id: 'ab12cd34-0000-4000-8000-000000000000', categoria: 'Pneu', protocolo: null },
        { id: 'x', categoria: 'Luz de alerta', protocolo: 'CH-9' },
      ],
      em_aprovacao: null,
    };
    const html = renderToStaticMarkup(
      <Resultado
        enviado={enviado}
        rascunho={r}
        modelo={MODELO}
        validacaoInicial={validacaoSchema.parse(VALIDACAO_53)}
      />,
    );
    expect(html).toContain('Checklist enviado e registrado na ficha do veículo.');
    expect(html).toContain(
      'Abri automaticamente 2 chamado(s): AB12CD34 (Pneu), CH-9 (Luz de alerta).',
    );
    expect(html).toContain('Refazer foto');
    expect(html).toContain('Fotos com código de integridade (SHA-256) · registrado na auditoria');
    const atrasado = renderToStaticMarkup(
      <Resultado
        enviado={{
          ...enviado,
          chamados_abertos: [],
          em_aprovacao: {
            enviado_em: '2026-11-28T12:00:00Z',
            aprovacao_ate: '2026-11-28T12:10:00Z',
          },
        }}
        rascunho={r}
        modelo={MODELO}
      />,
    );
    expect(atrasado).toContain('Checklist em aprovação');
    expect(atrasado).toContain('às 08:00');
    expect(atrasado).toContain('(até 08:10)');
    expect(atrasado).not.toContain('Abri automaticamente');
  });
});
