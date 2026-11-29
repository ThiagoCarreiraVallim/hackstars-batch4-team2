import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA, semana, VEICULO_ID } from '@/lib/campo/__fixtures__/campo';
import { AvisoChecklist } from './aviso-checklist';

const html = (status: string, extra: Partial<ReturnType<typeof semana>> = {}) =>
  renderToStaticMarkup(
    <AvisoChecklist
      situacao={{ ...semana(status), ...extra }}
      veiculoId={VEICULO_ID}
      agora={AGORA}
    />,
  );

describe('AvisoChecklist', () => {
  it('em dia: só a caixa verde e o quadro do prazo, sem botão', () => {
    const h = html('entregue');
    expect(h).toContain('Tudo em dia!');
    expect(h).toContain('#14866D');
    expect(h).not.toContain('Fazer checklist agora');
    expect(h).toContain('Prazo semanal do checklist:');
    expect(h).toContain('Todas as sextas-feiras, até as 17:00');
    expect(h).toContain('Após o prazo semanal, o abastecimento será temporariamente bloqueado');
  });

  it('pendente: falta para o prazo, botão e quem pode fazer', () => {
    const h = html('pendente');
    expect(h).toContain('Lembrete amigável');
    expect(h).toContain('#2563EB');
    // quarta 10:00 → sexta 17:00 = 2 dias e 7 h
    expect(h).toContain('Faltam <strong class="tabular-nums">2 dias e 7 h</strong> para o prazo.');
    expect(h).toContain(`href="/campo/checklist?veiculo_id=${VEICULO_ID}"`);
    expect(h).toContain('Fazer checklist agora');
    expect(h).toContain('Qualquer um destes pode fazer: Ana, João.');
  });

  it('vence em 24 h, em aprovação e bloqueado', () => {
    expect(html('vence_24h')).toContain('Prazo próximo');
    expect(html('em_aprovacao')).toContain('Quase lá');
    const b = html('bloqueado', { prazo: new Date('2025-11-21T21:00:00Z'), usuarios: [] });
    expect(b).toContain('Regularização necessária');
    expect(b).toContain('role="alert"');
    expect(b).toContain('O prazo venceu em');
    expect(b).not.toContain('Qualquer um destes');
  });

  it('recusado pela gestão: "Checklist recusado — refaça" com o motivo, só se não entregue', () => {
    const recusa = { checklistId: 'ck1', motivo: 'Fotos borradas', recusadoEm: AGORA };
    const h = html('pendente', { recusa });
    expect(h).toContain('Checklist recusado — refaça');
    expect(h).toContain('Motivo: Fotos borradas');
    expect(h).toContain('Fazer checklist agora');
    expect(html('entregue', { recusa })).not.toContain('Checklist recusado');
    expect(html('pendente')).not.toContain('data-recusa');
  });
});
