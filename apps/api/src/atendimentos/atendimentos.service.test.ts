import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AtendimentosRepositorioFalso } from '../__fixtures__/atendimentos';
import { NAO_EXISTE, PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { AtendimentosService } from './atendimentos.service';
import { criarAtendimentoSchema, filtrosAtendimentosSchema } from './atendimentos.schema';

// 28/11/2026 08:20 em Cuiabá (12:20 UTC)
const AGORA = new Date('2026-11-28T12:20:00Z');
const novo = (idMensagem: string) =>
  criarAtendimentoSchema.parse({ pessoaId: PESSOAS.thiago, veiculoId: VEICULOS.polo, idMensagem });

describe('AtendimentosService', () => {
  let repo: AtendimentosRepositorioFalso;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: AtendimentosService;

  beforeEach(() => {
    repo = new AtendimentosRepositorioFalso();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new AtendimentosService(repo, { registrar } as unknown as AuditoriaService);
  });

  it('numera por dia em Cuiabá e continua depois das ordens de serviço', async () => {
    const a1 = (await servico.abrir(novo('w1'), 'servico', AGORA)) as { codigo: string };
    expect(a1.codigo).toBe('OS-20261128-0001');
    repo.codigosOs.push('OS-20261128-0007');
    const a2 = (await servico.abrir(novo('w2'), 'servico', AGORA)) as { codigo: string };
    expect(a2.codigo).toBe('OS-20261128-0008');
    // 23:30 em Cuiabá ainda é o dia 28; 00:30 já é o 29
    const noite = (await servico.abrir(
      novo('w3'),
      'servico',
      new Date('2026-11-29T03:30:00Z'),
    )) as {
      codigo: string;
    };
    expect(noite.codigo).toBe('OS-20261128-0009');
    const madrugada = (await servico.abrir(
      novo('w4'),
      'servico',
      new Date('2026-11-29T04:30:00Z'),
    )) as { codigo: string };
    expect(madrugada.codigo).toBe('OS-20261129-0001');
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'atendimento.aberto', atorId: 'servico' }),
    );
  });

  it('mesma id_mensagem devolve a mesma OS embrulhada em Repetido', async () => {
    const a1 = await servico.abrir(novo('w1'), 'servico', AGORA);
    const a2 = await servico.abrir(novo('w1'), 'servico', AGORA);
    expect(a2).toBeInstanceOf(Repetido);
    expect((a2 as Repetido<{ id: string }>).registro.id).toBe((a1 as { id: string }).id);
    expect(repo.linhas).toHaveLength(1);
  });

  it('código disputado: tenta o próximo; depois de 5 colisões desiste com 409', async () => {
    repo.colisoes = 2;
    const a = (await servico.abrir(novo('w1'), 'servico', AGORA)) as { codigo: string };
    expect(a.codigo).toBe('OS-20261128-0003');
    repo.colisoes = 5;
    await expect(servico.abrir(novo('w2'), 'servico', AGORA)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('erro que não é de código propaga', async () => {
    repo.criar = vi.fn().mockRejectedValue(new Error('fk'));
    await expect(servico.abrir(novo('w1'), 'servico', AGORA)).rejects.toThrow('fk');
  });

  it('PATCH: resolvido encerra, reabrir limpa; texto livre não vai para a auditoria', async () => {
    const { id } = (await servico.abrir(novo('w1'), 'servico', AGORA)) as { id: string };
    const depois = await servico.atualizar(
      id,
      { situacao: 'resolvido', resumo: 'Thiago perguntou do cartão', prioridade: 'alta' },
      'servico',
      AGORA,
    );
    expect(depois).toMatchObject({ situacao: 'resolvido', encerradoEm: AGORA, prioridade: 'alta' });
    const evento = registrar.mock.calls.at(-1)![0];
    expect(evento).toMatchObject({ acao: 'atendimento.atualizado' });
    expect(JSON.stringify(evento)).not.toContain('Thiago');
    expect(evento.dados.mudancas.resumo).toEqual({ alterado: true });
    expect(evento.dados.mudancas.situacao).toEqual({ antes: 'aberto', depois: 'resolvido' });

    const reaberto = await servico.atualizar(id, { situacao: 'em_andamento' }, 'servico', AGORA);
    expect(reaberto.encerradoEm).toBeNull();
  });

  it('PATCH vazio ou igual não grava nem audita; 404 quando não existe', async () => {
    const { id } = (await servico.abrir(novo('w1'), 'servico', AGORA)) as { id: string };
    registrar.mockClear();
    expect((await servico.atualizar(id, {}, 'servico')).id).toBe(id);
    await servico.atualizar(id, { prioridade: 'media' }, 'servico');
    expect(registrar).not.toHaveBeenCalled();
    await expect(servico.atualizar(NAO_EXISTE, {}, 'x')).rejects.toBeInstanceOf(NotFoundException);
    repo.atualizar = vi.fn().mockResolvedValue(null);
    await expect(servico.atualizar(id, { prioridade: 'alta' }, 'x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lista e detalhe com vinculados', async () => {
    await servico.abrir(novo('w1'), 'servico', AGORA);
    const lista = await servico.listar(filtrosAtendimentosSchema.parse({ situacao: 'aberto' }));
    expect(lista).toHaveLength(1);
    const detalhe = await servico.detalhe(lista[0]!.id);
    expect(detalhe.vinculados.checklists).toEqual([]);
    await expect(servico.detalhe(NAO_EXISTE)).rejects.toBeInstanceOf(NotFoundException);
  });
});
