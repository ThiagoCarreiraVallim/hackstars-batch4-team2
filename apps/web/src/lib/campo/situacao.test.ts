import { describe, expect, it } from 'vitest';
import { AGORA, apiFalsa, checklist, semana, veiculo } from './__fixtures__/campo';
import {
  AVISO_CHECKLIST,
  BADGE_SITUACAO,
  obterSituacao,
  primeirosNomes,
  textoCondutoresDoVeiculo,
  textoFalta,
  travaApp,
} from './situacao';

describe('obterSituacao', () => {
  it('usa a linha do C2 do veículo', async () => {
    const api = apiFalsa({ semana: async () => [semana('vence_24h')] });
    expect((await obterSituacao(api, veiculo, AGORA)).status).toBe('vence_24h');
  });

  it('sem C2 (404), calcula pela regra do domínio com o último checklist', async () => {
    const semC2 = apiFalsa({ semana: async () => null, checklists: async () => [checklist(1)] });
    const s = await obterSituacao(semC2, veiculo, AGORA);
    // último checklist 21/11 (semana passada); hoje quarta 26/11: o prazo de 21/11 foi cumprido
    expect(s.status).toBe('pendente');
    expect(s.ultimoChecklistEm).toEqual(checklist(1).realizadoEm);
    const nunca = apiFalsa({ semana: async () => [], checklists: async () => [] });
    expect((await obterSituacao(nunca, veiculo, AGORA)).status).toBe('bloqueado');
  });
});

describe('textos do aviso (v14)', () => {
  it('cada estado tem os textos exatos', () => {
    expect(AVISO_CHECKLIST.entregue.titulo).toBe('Tudo em dia!');
    expect(AVISO_CHECKLIST.pendente.texto).toBe(
      'Seu checklist semanal está disponível. Reserve alguns segundos para atualizá-lo.',
    );
    expect(AVISO_CHECKLIST.vence_24h.titulo).toBe('Prazo próximo');
    expect(AVISO_CHECKLIST.em_aprovacao.texto).toBe(
      'Checklist recebido. A liberação acontece em até 10 minutos.',
    );
    expect(AVISO_CHECKLIST.bloqueado.cor).toContain('#DC2626');
    expect(BADGE_SITUACAO.vence_24h).toEqual({ rotulo: 'Vence em menos de 24 h', tom: 'atencao' });
  });

  it('tempo que falta para o prazo', () => {
    const h = (n: number) => new Date(AGORA.getTime() + n * 3_600_000);
    expect(textoFalta(h(51), AGORA)).toBe('2 dias e 3 h');
    expect(textoFalta(h(24), AGORA)).toBe('1 dia e 0 h');
    expect(textoFalta(h(5.5), AGORA)).toBe('5 h');
    expect(textoFalta(h(0.5), AGORA)).toBe('menos de 1 h');
    expect(textoFalta(h(-1), AGORA)).toBeNull();
  });

  it('quem pode fazer o checklist: só com 2+ condutores, só o primeiro nome', () => {
    expect(
      primeirosNomes([{ nome: 'Ana Souza' }, { nome: ' João  Lima' }, { nome: 'Ana B' }]),
    ).toBe('Ana, João');
    expect(textoCondutoresDoVeiculo([{ nome: 'Ana Souza' }])).toBeNull();
    expect(textoCondutoresDoVeiculo([{ nome: 'Ana Souza' }, { nome: 'João Lima' }])).toBe(
      'O checklist é do veículo. Qualquer um destes pode fazer: Ana, João.',
    );
  });

  it('bloqueado e em aprovação travam o app', () => {
    expect(travaApp('bloqueado')).toBe(true);
    expect(travaApp('em_aprovacao')).toBe(true);
    expect(travaApp('vence_24h')).toBe(false);
    expect(travaApp(null)).toBe(false);
  });
});
