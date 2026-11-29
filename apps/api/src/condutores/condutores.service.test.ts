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
    const [c] = await servico.listar(filtros(), gestor, AGORA);
    expect(c).toMatchObject({
      cpf: '***.982.247-**',
      cnh: '*******5678',
      cnhValidade: '2026-12-10',
      alertaCnh: { situacao: 'vencendo', dias: 12 },
    });
    expect(repo.listar).toHaveBeenCalledWith(
      expect.any(Object),
      new Date('2026-11-28T00:00:00Z'),
      expect.any(Object),
    );
    expect(registrar).not.toHaveBeenCalled();
  });

  it('revela só com o escopo e registra a leitura na auditoria', async () => {
    const [c] = await servico.listar(filtros({ revelar: 'true' }), gestor, AGORA);
    expect(c).toMatchObject({ cpf: '52998224725', cnh: '04512345678' });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'condutor.dados_pessoais_lidos', atorId: 'sub-g' }),
    );
    const [doAgente] = await servico.listar(filtros({ revelar: 'true' }), SERVICO, AGORA);
    expect(doAgente!.cpf).toBe('***.982.247-**');
  });

  it('detalhe com antecedência própria e 404', async () => {
    const c = await servico.detalhe(LINHA.id, { revelar: false, diasAlerta: 5 }, gestor, AGORA);
    expect(c.alertaCnh.situacao).toBe('em_dia');
    await servico.detalhe(LINHA.id, { revelar: true, diasAlerta: 5 }, gestor, AGORA);
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ entidadeId: LINHA.id }));
    await expect(
      servico.detalhe(
        'c0000000-0000-4000-8000-000000000999',
        { revelar: false, diasAlerta: 30 },
        gestor,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('escopo por setor (C4)', () => {
    const SETOR = '7a000000-0000-4000-8000-0000000000d1';
    const gestorFilial = (departamentoIds: string[], filialId: string | null = LINHA.filialId) =>
      ({
        ...SERVICO,
        tipo: 'pessoa',
        logtoId: 'sub-gil',
        papeis: ['gestor_filial'],
        filialId,
        departamentoIds,
      }) as Autenticado;

    it('gestor com setores: passa filial, setores e "sem setor" ao repositório', async () => {
      await servico.listar(filtros(), gestorFilial([SETOR]), AGORA);
      expect(repo.listar).toHaveBeenCalledWith(expect.any(Object), expect.any(Date), {
        filialIds: [LINHA.filialId],
        departamentoIds: [SETOR],
        incluirSemDepartamento: true,
        vazio: false,
      });
    });

    it('gestor sem setores: a filial inteira', async () => {
      await servico.listar(filtros(), gestorFilial([]), AGORA);
      expect(repo.listar).toHaveBeenCalledWith(expect.any(Object), expect.any(Date), {
        filialIds: [LINHA.filialId],
        vazio: false,
      });
    });

    it('filtro de outra filial ou gestor sem filial: lista vazia, sem consultar', async () => {
      const outra = '7a000000-0000-4000-8000-000000000002';
      expect(await servico.listar(filtros({ filialId: outra }), gestorFilial([]), AGORA)).toEqual(
        [],
      );
      expect(await servico.listar(filtros(), gestorFilial([SETOR], null), AGORA)).toEqual([]);
      expect(repo.listar).not.toHaveBeenCalled();
    });

    it('detalhe fora do escopo dá 404 (o repositório não acha)', async () => {
      repo.porId.mockResolvedValueOnce(null);
      await expect(
        servico.detalhe(LINHA.id, { revelar: false, diasAlerta: 30 }, gestorFilial([SETOR]), AGORA),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.porId).toHaveBeenCalledWith(
        LINHA.id,
        expect.objectContaining({ filialIds: [LINHA.filialId], departamentoIds: [SETOR] }),
      );
      await expect(
        servico.detalhe(
          LINHA.id,
          { revelar: false, diasAlerta: 30 },
          gestorFilial([], null),
          AGORA,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('gestão de frota e token de serviço: sem restrição', async () => {
      await servico.listar(filtros(), gestor, AGORA);
      await servico.listar(filtros(), SERVICO, AGORA);
      for (const chamada of repo.listar.mock.calls.slice(-2)) {
        expect(chamada[2]).toEqual({ vazio: false });
      }
    });
  });
});
