// POST /checklists/:id/recusar no service: invalidação lógica, semana volta a pendente,
// bloqueio reaplicado fora do prazo, idempotência, permissões e aviso C1. Dados SIMULADOS.
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { NAO_EXISTE, PESSOAS, VEICULOS } from '../../__fixtures__/cenario';
import {
  DEPARTAMENTO_SERVICOS,
  agenteFalso,
  montarSemanal,
} from '../../__fixtures__/checklist-semanal';
import { FILIAL_SINOP, FILIAL_SORRISO } from '../../__fixtures__/veiculos';
import { SERVICO, type Autenticado } from '../../auth/usuario-atual';
import { AgenteErro } from '../../lib/agente.client';
import type { NovoChecklist } from '../checklists.repositorio';
import { criarChecklistSchema } from '../checklists.schema';

const mt = (local: string) => new Date(`${local}:00-04:00`);
// prazo da semana: sexta 04/12/2026 17:00 (Cuiabá)
const TERCA = mt('2026-12-01T09:00');
const QUARTA = mt('2026-12-02T10:00');
const SABADO = mt('2026-12-05T10:00');
const MOTIVO = 'Fotos de outro veículo';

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
const frota = pessoa({ logtoId: 'sub-frota', papel: 'gestao_frota', papeis: ['gestao_frota'] });
const gestorSinop = pessoa({
  logtoId: 'sub-gestor',
  papel: 'gestor_filial',
  papeis: ['gestor_filial'],
  filialId: FILIAL_SINOP,
});

function montar(opcoes: Parameters<typeof montarSemanal>[0] = {}) {
  const m = montarSemanal(opcoes);
  m.repo.usuarios.set(VEICULOS.polo, [{ pessoaId: PESSOAS.maria, nome: 'Condutora Simulada' }]);
  m.repo.fones.set(PESSOAS.maria, '+5566999990002');
  return m;
}

async function checklist(
  m: ReturnType<typeof montarSemanal>,
  em: Date,
  prazoSituacao: NovoChecklist['prazoSituacao'] = 'no_prazo',
) {
  const base = criarChecklistSchema.parse({ veiculoId: VEICULOS.polo, condutorId: PESSOAS.maria });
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
      aprovacaoAte: null,
    },
    em,
  );
  return id;
}

const polo = (m: ReturnType<typeof montarSemanal>) =>
  m.checklists.veiculos.find((v) => v.id === VEICULOS.polo)!;

describe('ChecklistSemanalService.recusar', () => {
  it('fora do prazo: invalida, bloqueia o cartão, audita e avisa o condutor', async () => {
    const m = montar();
    const id = await checklist(m, TERCA);
    expect((await m.servico.semana(frota, { veiculoId: VEICULOS.polo }, SABADO))[0]!.status).toBe(
      'entregue',
    );

    const r = await m.servico.recusar(id, { motivo: MOTIVO }, frota, SABADO);
    expect(r).toEqual({
      id,
      veiculoId: VEICULOS.polo,
      placa: 'RQP3E45',
      prazoSituacao: 'recusado',
      recusadoEm: SABADO,
      recusadoPor: 'sub-frota',
      motivoRecusa: MOTIVO,
      status: 'bloqueado',
      cartao: 'bloqueado',
    });
    // nunca apaga: o checklist segue no histórico, marcado
    expect(await m.checklists.porId(id)).toMatchObject({
      prazoSituacao: 'recusado',
      revisao: 'recusado',
      motivoRecusa: MOTIVO,
      recusadoPor: 'sub-frota',
    });
    expect(await m.checklists.ultimoDoVeiculo(VEICULOS.polo)).toBeNull();
    expect(polo(m).cartaoStatus).toBe('bloqueado');
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'checklist.recusado',
        entidadeId: id,
        dados: expect.objectContaining({ motivo: MOTIVO, antes: 'no_prazo' }),
      }),
    );
    expect(m.registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'cartao.bloqueado' }));
    expect(m.agente.enviarNotificacoes).toHaveBeenCalledWith([
      {
        idEvento: `checklist_recusado:${id}:${PESSOAS.maria}`,
        tipo: 'checklist_recusado',
        pessoaId: PESSOAS.maria,
        telefone: '+5566999990002',
        dados: { placa: 'RQP3E45', checklist_id: id, motivo: MOTIVO },
      },
    ]);
    const [linha] = await m.servico.semana(frota, { veiculoId: VEICULOS.polo }, SABADO);
    expect(linha).toMatchObject({
      status: 'bloqueado',
      checklistId: null,
      recusa: { checklistId: id, motivo: MOTIVO, recusadoEm: SABADO },
    });
  });

  it('idempotente: recusar de novo devolve o mesmo estado sem bloquear, auditar ou avisar', async () => {
    const m = montar();
    const id = await checklist(m, TERCA);
    await m.servico.recusar(id, { motivo: MOTIVO }, frota, SABADO);
    const depois = mt('2026-12-05T11:00');
    const r = await m.servico.recusar(id, { motivo: 'Outro motivo' }, gestorSinop, depois);
    expect(r).toMatchObject({
      recusadoEm: SABADO,
      recusadoPor: 'sub-frota',
      motivoRecusa: MOTIVO,
      cartao: null,
    });
    expect(m.registrar.mock.calls.filter(([e]) => e.acao === 'checklist.recusado')).toHaveLength(1);
    expect(m.checklists.eventos).toHaveLength(1);
    expect(m.agente.enviarNotificacoes).toHaveBeenCalledTimes(1);
  });

  it('no prazo: a semana volta a pendente sem bloquear; o condutor refaz na mesma semana', async () => {
    const m = montar();
    await checklist(m, mt('2026-11-25T09:00')); // semana anterior em dia
    const id = await checklist(m, TERCA);
    const r = await m.servico.recusar(id, { motivo: MOTIVO }, gestorSinop, QUARTA);
    expect(r).toMatchObject({ status: 'pendente', cartao: null });
    expect(polo(m).cartaoStatus).toBe('liberado');
    expect(m.checklists.eventos).toEqual([]);
    expect(await m.servico.semana(frota, { veiculoId: VEICULOS.polo }, QUARTA)).toMatchObject([
      { status: 'pendente', recusa: { motivo: MOTIVO } },
    ]);

    const novo = await checklist(m, mt('2026-12-02T11:00'));
    const [linha] = await m.servico.semana(frota, { veiculoId: VEICULOS.polo }, QUARTA);
    expect(linha).toMatchObject({ status: 'entregue', checklistId: novo, recusa: null });
  });

  it('recusa o aprovado pelo gestor; a aprovação de um recusado dá 409', async () => {
    const m = montar();
    const id = await checklist(m, TERCA, 'em_aprovacao');
    await m.checklists.aprovar(id, {
      prazoSituacao: 'aprovado_gestor',
      aprovadoPor: 'sub-gestor',
      agora: TERCA,
    });
    const r = await m.servico.recusar(id, { motivo: MOTIVO }, frota, SABADO);
    expect(r).toMatchObject({ prazoSituacao: 'recusado', cartao: 'bloqueado' });
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ dados: expect.objectContaining({ antes: 'aprovado_gestor' }) }),
    );
    await expect(m.servico.aprovar(id, { origem: 'web' }, frota)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('permissões: condutor, diretoria e token de serviço = 403; 404 sem checklist', async () => {
    const m = montar();
    const id = await checklist(m, TERCA);
    const condutor = pessoa({
      papel: 'condutor',
      papeis: ['condutor'],
      condutorId: PESSOAS.maria,
    });
    const diretoria = pessoa({ papel: 'diretoria', papeis: ['diretoria'] });
    for (const u of [condutor, diretoria, SERVICO]) {
      await expect(m.servico.recusar(id, { motivo: MOTIVO }, u, SABADO)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    }
    await expect(
      m.servico.recusar(NAO_EXISTE, { motivo: MOTIVO }, frota, SABADO),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect((await m.checklists.porId(id))!.prazoSituacao).toBe('no_prazo');
  });

  it('gestor de filial só no escopo C4 (filial e setores)', async () => {
    const m = montar({
      escopo: {
        escopoDaSessao: () => ({
          filialIds: [FILIAL_SINOP],
          departamentoIds: [DEPARTAMENTO_SERVICOS],
        }),
        departamentosDoGestor: async () => [DEPARTAMENTO_SERVICOS],
      },
    });
    const id = await checklist(m, TERCA);
    // veículo sem departamento: fora dos setores do gestor
    await expect(
      m.servico.recusar(id, { motivo: MOTIVO }, gestorSinop, QUARTA),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const deSorriso = { ...gestorSinop, filialId: FILIAL_SORRISO };
    polo(m).departamentoId = DEPARTAMENTO_SERVICOS;
    await expect(
      m.servico.recusar(id, { motivo: MOTIVO }, deSorriso, QUARTA),
    ).rejects.toBeInstanceOf(ForbiddenException);
    // no setor dele: pode; gestão de frota passa por cima do escopo
    await expect(
      m.servico.recusar(id, { motivo: MOTIVO }, gestorSinop, QUARTA),
    ).resolves.toMatchObject({ prazoSituacao: 'recusado' });
  });

  it('falha do agente não desfaz a recusa e libera a reserva do aviso', async () => {
    const agente = agenteFalso();
    agente.enviarNotificacoes.mockRejectedValueOnce(new AgenteErro(502, 'Agente indisponível'));
    const m = montar({ agente });
    const id = await checklist(m, TERCA);
    const r = await m.servico.recusar(id, { motivo: MOTIVO }, frota, QUARTA);
    expect(r.prazoSituacao).toBe('recusado');
    expect(m.repo.avisos.size).toBe(0);
    // recusar de novo tenta o aviso outra vez
    await m.servico.recusar(id, { motivo: MOTIVO }, frota, QUARTA);
    expect(agente.enviarNotificacoes).toHaveBeenCalledTimes(2);
    expect(m.repo.avisos.has(`checklist_recusado:${id}:${PESSOAS.maria}`)).toBe(true);
  });

  it('agente sem token: recusa sem aviso', async () => {
    const m = montar({ agente: agenteFalso(false) });
    const id = await checklist(m, TERCA);
    await m.servico.recusar(id, { motivo: MOTIVO }, frota, QUARTA);
    expect(m.agente.enviarNotificacoes).not.toHaveBeenCalled();
  });
});
