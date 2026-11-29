import { describe, expect, it, vi } from 'vitest';
import { SERVICO } from '../auth/usuario-atual';
import type { ChecklistModelosRepositorio } from '../checklists/checklist-modelos.repositorio';
import type { ChecklistsService } from '../checklists/checklists.service';
import type { ChecklistSemanalService } from '../checklists/semanal/checklist-semanal.service';
import { repetido } from '../comum/idempotencia.interceptor';
import { ChecklistsDoEmprestimoNest, bloqueadoPeloCadastro } from './checklists.port';

const veiculo = (id: string, filialId: string, extra = {}) => ({
  id,
  filialId,
  cartaoStatus: 'liberado' as const,
  situacao: 'ativo',
  ...extra,
});

function criar(opts: { semana?: ChecklistSemanalService['semana']; vigente?: unknown } = {}) {
  const checklists = { registrar: vi.fn().mockResolvedValue({ id: 'ck-1' }) };
  const modelos = { vigente: vi.fn().mockResolvedValue(opts.vigente ?? null) };
  const semanal = { semana: vi.fn(opts.semana ?? (async () => [])) };
  const porta = new ChecklistsDoEmprestimoNest(
    checklists as unknown as ChecklistsService,
    modelos as unknown as ChecklistModelosRepositorio,
    semanal as unknown as ChecklistSemanalService,
  );
  return { porta, checklists, modelos, semanal };
}

describe('ChecklistsDoEmprestimoNest', () => {
  it('modelo vigente: fotos e perguntas Sim/Não', async () => {
    const { porta } = criar({
      vigente: {
        id: 'm1',
        versao: 1,
        nome: 'C1',
        itens: [],
        fotos: [
          {
            id: 'f',
            posicao: 'frente',
            rotulo: 'Frente',
            instrucao: 'i',
            obrigatoria: true,
            ordem: 1,
          },
        ],
        perguntas: [
          {
            codigo: 'pneus_ok',
            rotulo: 'Pneus em bom estado?',
            problemaQuando: 'nao',
            abreChamado: false,
            categoriaChamado: null,
          },
        ],
      },
    });
    expect(await porta.modelo()).toEqual({
      id: 'm1',
      fotos: [{ posicao: 'frente', rotulo: 'Frente', instrucao: 'i', obrigatoria: true }],
      perguntas: [{ codigo: 'pneus_ok', rotulo: 'Pneus em bom estado?', problemaQuando: 'nao' }],
    });
    expect(await criar().porta.modelo()).toBeNull();
  });

  it('grava pelo ChecklistsService (checklist normal do veículo, conta como semanal)', async () => {
    const { porta, checklists } = criar();
    checklists.registrar.mockResolvedValueOnce(repetido({ id: 'ck-2' }));
    const dados = {
      veiculoId: 'v',
      condutorId: 'c',
      modeloId: 'm',
      km: 10,
      respostas: [],
      observacoes: null,
      fotos: [],
    };
    const agora = new Date('2025-11-28T12:00:00Z');
    expect(await porta.registrar(dados, 'sub', agora)).toBe('ck-2');
    expect(checklists.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        veiculoId: 'v',
        condutorId: 'c',
        modeloId: 'm',
        km: 10,
        origem: 'pwa',
      }),
      'sub',
      agora,
    );
  });

  it('bloqueado pelo C2 ou, de reserva, pelo cadastro', async () => {
    expect(bloqueadoPeloCadastro({ cartaoStatus: 'bloqueado', situacao: 'ativo' })).toBe(true);
    expect(bloqueadoPeloCadastro({ cartaoStatus: 'liberado', situacao: 'bloqueado' })).toBe(true);
    const { porta, semanal } = criar({
      semana: async () =>
        [
          { veiculoId: 'v1', status: 'bloqueado' },
          { veiculoId: 'v2', status: 'entregue' },
          { veiculoId: 'fora', status: 'bloqueado' },
        ] as never,
    });
    const r = await porta.bloqueados(
      [
        veiculo('v1', 'f1'),
        veiculo('v2', 'f1'),
        veiculo('v3', 'f1', { cartaoStatus: 'bloqueado' }),
      ],
      new Date(),
    );
    expect([...r].sort()).toEqual(['v1', 'v3']);
    expect(semanal.semana).toHaveBeenCalledWith(SERVICO, { filialId: 'f1' }, expect.any(Date));
    expect(await porta.bloqueados([], new Date())).toEqual(new Set());
  });

  it('muitas filiais: uma leitura da frota; C2 fora do ar: só o cadastro', async () => {
    const { porta, semanal } = criar();
    await porta.bloqueados(
      ['a', 'b', 'c', 'd'].map((f) => veiculo(`v${f}`, f)),
      new Date(),
    );
    expect(semanal.semana).toHaveBeenCalledTimes(1);
    expect(semanal.semana).toHaveBeenCalledWith(SERVICO, {}, expect.any(Date));
    const falha = criar({ semana: async () => Promise.reject(new Error('banco')) });
    expect(
      await falha.porta.bloqueados([veiculo('v', 'f', { situacao: 'bloqueado' })], new Date()),
    ).toEqual(new Set(['v']));
  });
});
