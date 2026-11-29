import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import type { CondutoresRepositorio } from './condutores.repositorio';
import { filtrosCondutoresSchema, type CondutorLinha } from './condutores.schema';
import { CondutoresService } from './condutores.service';

const AGORA = new Date('2026-11-28T15:00:00Z');
const LINHA: CondutorLinha = {
  id: 'c0000000-0000-4000-8000-000000000006',
  nome: 'Pessoa Simulada',
  cpf: '52998224725',
  cnh: '04512345678',
  cnhValidade: new Date('2026-12-10T00:00:00Z'),
  filialId: '7a000000-0000-4000-8000-000000000001',
  filial: 'Sinop',
  departamentoId: '7a000000-0000-4000-8000-0000000000d1',
  telefone: null,
  email: null,
  papel: 'condutor',
  ativo: true,
  cadastroBloqueado: false,
  motivoBloqueio: null,
  exigirDocumentacao: false,
  veiculos: [],
  simulado: true,
};
const gestor: Autenticado = {
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-g',
  papeis: ['gestao_frota'],
};
const filtros = (f: Record<string, unknown> = {}) => filtrosCondutoresSchema.parse(f);

describe('CondutoresService', () => {
  let repo: { listar: ReturnType<typeof vi.fn>; porId: ReturnType<typeof vi.fn> };
  let registrar: ReturnType<typeof vi.fn>;
  let servico: CondutoresService;

  beforeEach(() => {
    repo = {
      listar: vi.fn().mockResolvedValue([structuredClone(LINHA)]),
      porId: vi.fn(async (id: string) => (id === LINHA.id ? structuredClone(LINHA) : null)),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new CondutoresService(
      repo as unknown as CondutoresRepositorio,
      { registrar } as unknown as AuditoriaService,
    );
  });

  it('mascara por padrão e calcula o alerta de CNH com o dia de MT', async () => {
    const [c] = await servico.listar(filtros(), gestor, {}, AGORA);
    expect(c).toMatchObject({
      cpf: '***.982.247-**',
      cnh: '*******5678',
      cnhValidade: '2026-12-10',
      alertaCnh: { situacao: 'vencendo', dias: 12 },
    });
    expect(repo.listar).toHaveBeenCalledWith(
      expect.any(Object),
      new Date('2026-11-28T00:00:00Z'),
      expect.objectContaining({ vazio: false }),
    );
    expect(registrar).not.toHaveBeenCalled();
  });

  it('revela só com o escopo e registra a leitura na auditoria', async () => {
    const [c] = await servico.listar(filtros({ revelar: 'true' }), gestor, {}, AGORA);
    expect(c).toMatchObject({ cpf: '52998224725', cnh: '04512345678' });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'condutor.dados_pessoais_lidos', atorId: 'sub-g' }),
    );
    const [doAgente] = await servico.listar(filtros({ revelar: 'true' }), SERVICO, {}, AGORA);
    expect(doAgente!.cpf).toBe('***.982.247-**');
  });

  it('detalhe com antecedência própria e 404', async () => {
    const c = await servico.detalhe(LINHA.id, { revelar: false, diasAlerta: 5 }, gestor, {}, AGORA);
    expect(c.alertaCnh.situacao).toBe('em_dia');
    await servico.detalhe(LINHA.id, { revelar: true, diasAlerta: 5 }, gestor, {}, AGORA);
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ entidadeId: LINHA.id }));
    await expect(
      servico.detalhe(
        'c0000000-0000-4000-8000-000000000999',
        { revelar: false, diasAlerta: 30 },
        gestor,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('escopo C4', () => {
    const FILIAL = LINHA.filialId;
    const OUTRA = '7a000000-0000-4000-8000-000000000002';

    it('gestor de filial: restringe pela filial e pelo setor, com os sem setor', async () => {
      await servico.listar(
        filtros(),
        gestor,
        { filialIds: [FILIAL], departamentoIds: [LINHA.departamentoId!] },
        AGORA,
      );
      expect(repo.listar.mock.calls[0]![2]).toMatchObject({
        filialIds: [FILIAL],
        departamentoIds: [LINHA.departamentoId],
        incluirSemDepartamento: true,
      });
    });

    it('filtro fora da área: lista vazia sem ir ao banco', async () => {
      expect(
        await servico.listar(filtros({ filialId: OUTRA }), gestor, { filialIds: [FILIAL] }),
      ).toEqual([]);
      expect(repo.listar).not.toHaveBeenCalled();
    });

    it('detalhe de outro setor ou filial: 404', async () => {
      const opcoes = { revelar: false, diasAlerta: 30 };
      await expect(
        servico.detalhe(LINHA.id, opcoes, gestor, {
          filialIds: [FILIAL],
          departamentoIds: ['7a000000-0000-4000-8000-0000000000d9'],
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        servico.detalhe(LINHA.id, opcoes, gestor, { filialIds: [OUTRA] }),
      ).rejects.toBeInstanceOf(NotFoundException);
      const c = await servico.detalhe(LINHA.id, opcoes, gestor, { filialIds: [FILIAL] });
      expect(c.id).toBe(LINHA.id);
    });
  });
});
