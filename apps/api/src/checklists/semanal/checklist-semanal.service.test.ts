import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NAO_EXISTE, PESSOAS, VEICULOS } from '../../__fixtures__/cenario';
import {
  DEPARTAMENTO_SERVICOS,
  GESTORA,
  agenteFalso,
  montarSemanal,
} from '../../__fixtures__/checklist-semanal';
import { FILIAL_SINOP, FILIAL_SORRISO } from '../../__fixtures__/veiculos';
import { SERVICO, type Autenticado } from '../../auth/usuario-atual';
import { AgenteErro } from '../../lib/agente.client';
import { criarChecklistSchema } from '../checklists.schema';
import type { NovoChecklist } from '../checklists.repositorio';
import { ChecklistSemanalService, criarAgente, opcoesSemanal } from './checklist-semanal.service';
import { configTeste } from '../../__fixtures__/config';

const mt = (local: string) => new Date(`${local}:00-04:00`);
const SABADO = mt('2026-12-05T10:00');

const pessoa = (extra: Partial<Autenticado>): Autenticado => ({
  tipo: 'pessoa',
  usuarioId: null,
  logtoId: 'sub-pessoa',
  nome: null,
  email: null,
  trocarSenha: false,
  papel: null,
  papeis: [],
  escopos: [],
  condutorId: null,
  filialId: null,
  departamentoIds: [],
  ...extra,
});
const gestorSinop = pessoa({
  logtoId: 'sub-gestor',
  papel: 'gestor_filial',
  papeis: ['gestor_filial'],
  filialId: FILIAL_SINOP,
});

/** Checklist direto no repositório falso. */
async function checklist(
  m: ReturnType<typeof montarSemanal>,
  veiculoId: string,
  em: Date,
  prazoSituacao: NovoChecklist['prazoSituacao'] = 'no_prazo',
  aprovacaoAte: Date | null = null,
) {
  const base = criarChecklistSchema.parse({ veiculoId, condutorId: PESSOAS.maria });
  const { fotos: _f, km: _k, modeloId: _m, realizadoEm: _r, ...dados } = base;
  const id = crypto.randomUUID();
  await m.checklists.criar(
    {
      ...dados,
      id,
      km: 1,
      kmInformado: false,
      modelo: null,
      realizadoEm: em,
      fotos: [],
      prazoSituacao,
      aprovacaoAte,
    },
    em,
  );
  return id;
}

function montar(opcoes: Parameters<typeof montarSemanal>[0] = {}) {
  const m = montarSemanal(opcoes);
  m.repo.usuarios.set(VEICULOS.strada, [{ pessoaId: PESSOAS.maria, nome: 'Condutora Simulada' }]);
  m.repo.usuarios.set(VEICULOS.polo, [{ pessoaId: PESSOAS.thiago, nome: 'Condutor Simulado' }]);
  m.repo.fones
    .set(PESSOAS.maria, '+5566999990002')
    .set(PESSOAS.thiago, '+5566999990004')
    .set(GESTORA.pessoaId, '+5566999990010');
  return m;
}

const idsEnviados = (agente: ReturnType<typeof agenteFalso>) =>
  agente.enviarNotificacoes.mock.calls.flatMap(([itens]) =>
    (itens as { idEvento: string }[]).map((i) => i.idEvento),
  );

afterEach(() => vi.useRealTimers());

describe('ChecklistSemanalService.semana (C2)', () => {
  it('status por veículo, ordenado; em aprovação vencido aparece como entregue', async () => {
    const m = montar();
    await checklist(m, VEICULOS.polo, mt('2026-12-01T09:00')); // entregue
    // strada: entregou fora do prazo às 09:00, aprovação até 09:10 (já passou, sem tick)
    await checklist(
      m,
      VEICULOS.strada,
      mt('2026-12-05T09:00'),
      'em_aprovacao',
      mt('2026-12-05T09:10'),
    );
    m.repo.fotosRefazer.set(VEICULOS.polo, ['frente']);
    const linhas = await m.servico.semana(SERVICO, {}, SABADO);
    expect(linhas.map((l) => [l.placa, l.status])).toEqual([
      ['SBU5F67', 'bloqueado'],
      ['RQP3E45', 'entregue'],
      ['SBR2C34', 'entregue'],
    ]);
    expect(linhas[1]).toMatchObject({
      veiculoId: VEICULOS.polo,
      usuarios: [{ pessoaId: PESSOAS.thiago, nome: 'Condutor Simulado' }],
      prazo: mt('2026-12-04T17:00'),
      ultimoChecklistEm: mt('2026-12-01T09:00'),
      aprovacaoAte: null,
      fotosRefazer: ['frente'],
    });
    expect(linhas[1]!.checklistId).toEqual(expect.any(String));
    // antes de 09:10 o mesmo veículo está em aprovação
    const antes = await m.servico.semana(
      SERVICO,
      { veiculoId: VEICULOS.strada },
      mt('2026-12-05T09:05'),
    );
    expect(antes).toMatchObject([{ status: 'em_aprovacao', aprovacaoAte: mt('2026-12-05T09:10') }]);
  });

  it('filtros; condutor sem checklists:ler vê só os veículos que usa', async () => {
    const m = montar();
    m.checklists.veiculos[0]!.departamentoId = DEPARTAMENTO_SERVICOS;
    expect(await m.servico.semana(SERVICO, { filialId: FILIAL_SORRISO }, SABADO)).toEqual([]);
    expect(
      (await m.servico.semana(SERVICO, { departamento: DEPARTAMENTO_SERVICOS }, SABADO)).map(
        (l) => l.veiculoId,
      ),
    ).toEqual([VEICULOS.polo]);
    const condutor = pessoa({ papel: 'condutor', papeis: ['condutor'], condutorId: PESSOAS.maria });
    expect((await m.servico.semana(condutor, {}, SABADO)).map((l) => l.veiculoId)).toEqual([
      VEICULOS.strada,
    ]);
    expect(await m.servico.semana(pessoa({ papeis: ['condutor'] }), {}, SABADO)).toEqual([]);
    expect(await m.servico.semana(gestorSinop, {}, SABADO)).toHaveLength(3);
  });
});

describe('ChecklistSemanalService.aprovar (C2)', () => {
  async function emAprovacao() {
    const m = montar();
    const id = await checklist(m, VEICULOS.strada, SABADO, 'em_aprovacao', mt('2026-12-05T10:10'));
    return { m, id };
  }

  it('gestor da filial: aprova, libera o cartão, avisa e audita; reenvio = 200', async () => {
    const { m, id } = await emAprovacao();
    const r = await m.servico.aprovar(id, { origem: 'web' }, gestorSinop, mt('2026-12-05T10:03'));
    expect(r).toMatchObject({
      id,
      veiculoId: VEICULOS.strada,
      placa: 'SBR2C34',
      prazoSituacao: 'aprovado_gestor',
      aprovadoPor: 'sub-gestor',
      liberacao: { cartao: 'liberado', prime: false },
    });
    expect(m.checklists.veiculos[1]!.cartaoStatus).toBe('liberado');
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'checklist.aprovado',
        dados: expect.objectContaining({ origem: 'web', automatico: false }),
      }),
    );
    expect(m.registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'cartao.liberado' }));
    expect(idsEnviados(m.agente)).toEqual([`checklist_liberado:${id}:${PESSOAS.maria}`]);
    const de_novo = await m.servico.aprovar(id, { origem: 'web' }, gestorSinop);
    expect(de_novo).toMatchObject({ prazoSituacao: 'aprovado_gestor', liberacao: null });
    const outro = pessoa({ logtoId: 'sub-frota', papeis: ['gestao_frota'] });
    await expect(m.servico.aprovar(id, { origem: 'web' }, outro)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('permissões: sem escopo, outra filial, token de serviço', async () => {
    const { m, id } = await emAprovacao();
    const condutor = pessoa({ papeis: ['condutor'] });
    await expect(m.servico.aprovar(id, { origem: 'web' }, condutor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const deSorriso = { ...gestorSinop, filialId: FILIAL_SORRISO };
    await expect(m.servico.aprovar(id, { origem: 'web' }, deSorriso)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(m.servico.aprovar(id, { origem: 'whatsapp' }, SERVICO)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    m.repo.pessoas
      .set(PESSOAS.maria, {
        id: PESSOAS.maria,
        ativo: true,
        papel: 'condutor',
        filialId: FILIAL_SINOP,
      })
      .set(PESSOAS.carlos, {
        id: PESSOAS.carlos,
        ativo: true,
        papel: 'gestor_filial',
        filialId: FILIAL_SORRISO,
      })
      .set(PESSOAS.lucas, {
        id: PESSOAS.lucas,
        ativo: false,
        papel: 'gestao_frota',
        filialId: FILIAL_SINOP,
      })
      .set(PESSOAS.ana, {
        id: PESSOAS.ana,
        ativo: true,
        papel: 'gestor_filial',
        filialId: FILIAL_SINOP,
      });
    for (const p of [PESSOAS.maria, PESSOAS.carlos, PESSOAS.lucas, NAO_EXISTE]) {
      await expect(
        m.servico.aprovar(id, { origem: 'whatsapp', pessoaId: p }, SERVICO),
      ).rejects.toThrow('Sem permissão para aprovar este checklist.');
    }
    const r = await m.servico.aprovar(
      id,
      { origem: 'whatsapp', pessoaId: PESSOAS.ana, idMensagem: 'w1' },
      SERVICO,
    );
    expect(r.aprovadoPor).toBe(`pessoa:${PESSOAS.ana}`);
  });

  it('404 sem checklist; 409 fora de aprovação', async () => {
    const m = montar();
    await expect(
      m.servico.aprovar(NAO_EXISTE, { origem: 'web' }, gestorSinop),
    ).rejects.toBeInstanceOf(NotFoundException);
    const id = await checklist(m, VEICULOS.strada, SABADO);
    await expect(m.servico.aprovar(id, { origem: 'web' }, gestorSinop)).rejects.toThrow(
      'Checklist não está em aprovação.',
    );
  });

  it('bloqueio de outro motivo fica mantido', async () => {
    const m = montar();
    const id = await checklist(m, VEICULOS.uno, SABADO, 'em_aprovacao', mt('2026-12-05T10:10'));
    const r = await m.servico.aprovar(id, { origem: 'web' }, gestorSinop, SABADO);
    expect(r.liberacao).toMatchObject({ cartao: 'mantido' });
    expect(m.checklists.veiculos[2]!.cartaoMotivo).toBe('multa');
  });
});

describe('ChecklistSemanalService.tick', () => {
  it('aprova automaticamente após 10 min e libera o cartão; avisa uma vez', async () => {
    const m = montar();
    const id = await checklist(m, VEICULOS.strada, SABADO, 'em_aprovacao', mt('2026-12-05T10:10'));
    expect((await m.servico.tick(mt('2026-12-05T10:09')))!.aprovados).toBe(0);
    const r = await m.servico.tick(mt('2026-12-05T10:10'));
    expect(r).toMatchObject({ aprovados: 1, liberados: 1 });
    expect((await m.checklists.porId(id))!).toMatchObject({
      prazoSituacao: 'aprovado_automatico',
      aprovadoPor: 'sistema',
    });
    expect(m.checklists.veiculos[1]!.cartaoStatus).toBe('liberado');
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'checklist.aprovado_automatico', entidadeId: id }),
    );
    expect(idsEnviados(m.agente)).toContain(`checklist_liberado:${id}:${PESSOAS.maria}`);
  });

  it('sexta 17:00 sem entrega bloqueia (motivo [checklist]); outro motivo não é tocado; avisa 1 vez', async () => {
    const m = montar();
    m.checklists.veiculos[1]!.cartaoStatus = 'liberado';
    m.checklists.veiculos[1]!.cartaoMotivo = null;
    await checklist(m, VEICULOS.polo, mt('2026-11-25T09:00')); // semana anterior em dia
    const prazo = mt('2026-12-04T17:00');
    const r = await m.servico.tick(prazo);
    expect(r).toMatchObject({ bloqueados: 2, falhas: 0 });
    const [polo, strada, uno] = m.checklists.veiculos;
    expect(strada).toMatchObject({
      cartaoStatus: 'bloqueado',
      cartaoMotivo: '[checklist] Checklist semanal não entregue até sexta, 04/12 às 17:00',
    });
    expect(polo!.cartaoStatus).toBe('bloqueado');
    expect(uno!.cartaoMotivo).toBe('multa');
    expect(m.checklists.eventos.filter((e) => e.acao === 'bloquear')).toHaveLength(2);
    expect(m.registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'cartao.bloqueado' }));
    const iso = prazo.toISOString();
    expect(idsEnviados(m.agente)).toEqual(
      expect.arrayContaining([
        `checklist_bloqueio:${VEICULOS.strada}:${iso}:${PESSOAS.maria}`,
        `checklist_bloqueio:${VEICULOS.strada}:${iso}:${GESTORA.pessoaId}`,
      ]),
    );
    const enviados = idsEnviados(m.agente).length;
    await m.servico.tick(mt('2026-12-04T17:01'));
    expect(idsEnviados(m.agente)).toHaveLength(enviados);
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'checklist.tick', dados: expect.any(Object) }),
    );
  });

  it('lembrete com menos de 24 h só aos usuários; tick 2 vezes envia 1 vez', async () => {
    const m = montar();
    for (const v of [VEICULOS.polo, VEICULOS.strada, VEICULOS.uno])
      await checklist(m, v, mt('2026-11-25T09:00'));
    const r1 = await m.servico.tick(mt('2026-12-04T08:00'));
    const r2 = await m.servico.tick(mt('2026-12-04T08:01'));
    expect(r1!.lembretes).toBe(2); // uno não tem usuário
    expect(r2!.lembretes).toBe(0);
    expect(idsEnviados(m.agente)).not.toContainEqual(expect.stringContaining(GESTORA.pessoaId));
    // reparo: strada em dia com cartão travado por checklist foi liberada
    expect(r1!.liberados).toBe(1);
  });

  it('gestor de outro departamento não recebe o aviso de bloqueio', async () => {
    const m = montar({
      escopo: {
        escopoDaSessao: () => ({}),
        departamentosDoGestor: async () => ['7d000000-0000-4000-8000-000000000099'],
      },
    });
    m.checklists.veiculos[1]!.cartaoStatus = 'liberado';
    m.checklists.veiculos[1]!.departamentoId = DEPARTAMENTO_SERVICOS;
    await m.servico.tick(mt('2026-12-04T17:00'));
    const ids = idsEnviados(m.agente);
    expect(ids).toContainEqual(expect.stringContaining(PESSOAS.maria));
    expect(ids).not.toContainEqual(expect.stringContaining(GESTORA.pessoaId));
  });

  it('agente falhou: desfaz a reserva e o próximo tick tenta de novo; bloqueio fica', async () => {
    const agente = agenteFalso();
    agente.enviarNotificacoes.mockRejectedValue(new AgenteErro(502, 'Agente indisponível'));
    const m = montar({ agente });
    m.checklists.veiculos[1]!.cartaoStatus = 'liberado';
    await m.servico.tick(mt('2026-12-04T17:00'));
    expect(m.checklists.veiculos[1]!.cartaoStatus).toBe('bloqueado');
    expect(m.repo.avisos.size).toBe(0);
    agente.enviarNotificacoes.mockResolvedValue({ aceitos: 1, ignorados: 0 });
    await m.servico.tick(mt('2026-12-04T17:01'));
    expect(idsEnviados(m.agente)).toContain(
      `checklist_bloqueio:${VEICULOS.strada}:${mt('2026-12-04T17:00').toISOString()}:${PESSOAS.maria}`,
    );
  });

  it('Prime falhou: cartão inalterado, falha contada e auditada', async () => {
    const prime = {
      bloquearAbastecimento: vi.fn().mockRejectedValue(new Error('timeout')),
      liberarAbastecimento: vi.fn(),
    };
    const m = montar({ prime });
    m.checklists.veiculos[1]!.cartaoStatus = 'liberado';
    m.checklists.veiculos[1]!.cartaoMotivo = null;
    const r = await m.servico.tick(mt('2026-12-04T17:00'));
    expect(r!.falhas).toBeGreaterThan(0);
    expect(m.checklists.veiculos[1]!.cartaoStatus).toBe('liberado');
    expect(m.checklists.eventos[0]).toMatchObject({ sucesso: false, acao: 'bloquear' });
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'cartao.bloqueio_falhou' }),
    );
  });

  it('virada da política: prazo anterior ao início não bloqueia', async () => {
    const m = montar({ politica: { politicaInicio: mt('2026-12-05T00:00') } });
    m.checklists.veiculos[1]!.cartaoStatus = 'liberado';
    expect((await m.servico.tick(mt('2026-12-05T10:00')))!.bloqueados).toBe(0);
  });

  it('com a trava ocupada, a segunda execução sai sem fazer nada', async () => {
    const m = montar();
    m.repo.ocupado = true;
    expect(await m.servico.tick(SABADO)).toBeNull();
    expect(m.registrar).not.toHaveBeenCalled();
  });

  it('intervalo opcional dentro da API (CHECKLIST_TICK_INTERVALO_S)', async () => {
    vi.useFakeTimers();
    const m = montar({ politica: { tickIntervaloS: 60 } });
    const tick = vi.spyOn(m.servico, 'tick').mockResolvedValue(null);
    m.servico.onApplicationBootstrap();
    vi.advanceTimersByTime(60_000);
    expect(tick).toHaveBeenCalledTimes(1);
    m.servico.onModuleDestroy();
    vi.advanceTimersByTime(120_000);
    expect(tick).toHaveBeenCalledTimes(1);
    montar().servico.onApplicationBootstrap(); // 0 = desligado
  });
});

describe('fábricas', () => {
  it('agente e opções a partir da config', () => {
    const c = configTeste({
      AGENTE_NOTIFICACAO_TOKEN: 'segredo',
      CHECKLIST_TICK_INTERVALO_S: '30',
    });
    expect(criarAgente(c).configurado).toBe(true);
    expect(opcoesSemanal(c)).toEqual({ politicaInicio: undefined, tickIntervaloS: 30 });
    expect(ChecklistSemanalService).toBeDefined();
  });
});
