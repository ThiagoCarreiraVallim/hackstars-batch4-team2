import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SituacaoSemana, StatusSemana } from '@/lib/campo/checklist/semana';
import { SituacaoChecklist, TelaChecklistEstado } from './situacao-checklist';

const AGORA = new Date('2026-11-25T14:00:00Z');
const situacao = (status: StatusSemana, extra: Partial<SituacaoSemana> = {}): SituacaoSemana => ({
  veiculoId: 'v1',
  placa: 'ABC1D23',
  modelo: 'Picape simulada',
  usuarios: [
    { pessoaId: 'p1', nome: 'Pessoa Um' },
    { pessoaId: 'p2', nome: 'Pessoa Dois' },
  ],
  status,
  prazo: new Date('2026-11-27T21:00:00Z'),
  ultimoChecklistEm: new Date('2026-11-24T11:30:00Z'),
  aprovacaoAte: new Date('2026-11-24T11:40:00Z'),
  recusa: null,
  ...extra,
});
const html = (s: SituacaoSemana) =>
  renderToStaticMarkup(
    <SituacaoChecklist situacao={s} agora={AGORA} condutorId="p2" acao={<button>agir</button>} />,
  );

describe('SituacaoChecklist (fixture do C2)', () => {
  it('pendente e vence_24h: card com Badge info/atencao', () => {
    const p = html(situacao('pendente'));
    expect(p).toContain('data-status="pendente"');
    expect(p).toContain('Pendente');
    expect(p).toContain('Faltam 2d 7h');
    expect(p).not.toContain('Quem pode liberar');
    const v = html(situacao('vence_24h'));
    expect(v).toContain('border-atencao');
    expect(v).toContain('Vence em menos de 24 h');
  });

  it('bloqueado: tela vermelha com placa grande, quem pode liberar e "você"', () => {
    const b = html(situacao('bloqueado'));
    expect(b).toContain('border-critico bg-critico-suave');
    expect(b).toContain('text-[28px]');
    expect(b).toContain('Picape simulada');
    expect(b).toContain('Quem pode liberar');
    expect(b).toContain('Qualquer pessoa que usa o ABC1D23 pode fazer e liberar para todos.');
    expect(b).toMatch(/Pessoa Dois<span[^>]*>você/);
    expect(b).not.toMatch(/Pessoa Um<span/);
    expect(b).toContain('Emergência? Fale com o gestor da sua filial.');
    expect(b).toContain('agir');
  });

  it('em aprovação: tela âmbar com os horários de Cuiabá; entregue: card ok', () => {
    const a = html(situacao('em_aprovacao'));
    expect(a).toContain('border-atencao bg-atencao-suave');
    expect(a).toContain('às 07:30');
    expect(a).toContain('(até 07:40)');
    const e = html(situacao('entregue'));
    expect(e).toContain('border-ok');
    expect(e).toContain('entregue em 24/11 07:30');
  });

  it('recusado: pendência "refaça" com o motivo acima do card e na tela cheia', () => {
    const recusa = { checklistId: 'ck1', motivo: 'Fotos de outro veículo', recusadoEm: AGORA };
    const p = html(situacao('pendente', { recusa }));
    expect(p).toContain('Checklist recusado — refaça');
    expect(p).toContain('Motivo: Fotos de outro veículo');
    expect(p).toContain('data-status="pendente"');
    expect(p).toContain('agir');
    const b = html(situacao('bloqueado', { recusa }));
    expect(b).toContain('Checklist recusado — refaça');
    expect(b).toContain('data-status="bloqueado"');
    expect(html(situacao('entregue', { recusa }))).not.toContain('data-recusa');
  });
});

describe('TelaChecklistEstado', () => {
  it('textos de sem veículo, sem modelo, 403 e erro', () => {
    expect(renderToStaticMarkup(<TelaChecklistEstado tipo="sem_veiculo" />)).toContain(
      'Você não tem veículo vinculado ao seu cadastro. Fale com o gestor da sua filial.',
    );
    expect(renderToStaticMarkup(<TelaChecklistEstado tipo="sem_modelo" />)).toContain(
      'Não há modelo de checklist ativo. Fale com a gestão de frota.',
    );
    expect(renderToStaticMarkup(<TelaChecklistEstado tipo="sem_permissao" />)).toContain(
      'Seu perfil não pode fazer checklist.',
    );
    const erro = renderToStaticMarkup(<TelaChecklistEstado tipo="erro" />);
    expect(erro).toContain('role="alert"');
    expect(erro).toContain('Tentar de novo');
  });
});
