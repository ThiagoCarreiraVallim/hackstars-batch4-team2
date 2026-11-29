import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  F_PAINEL,
  F_TRASEIRA,
  MODELO_ID,
  P_BARULHO,
  P_PNEUS,
  idsSequenciais,
  modeloFalso,
} from './__fixtures__/modelo';
import type { ChecklistVersoesRepositorio } from './checklist-versoes.repositorio';
import { MSG_CONFLITO, novaVersaoSchema } from './checklist-versoes.schema';
import { ChecklistVersoesService, MSG_SEM_MUDANCA } from './checklist-versoes.service';
import type { ModeloCompleto, PlanoVersao } from './versionamento';

const AGORA = new Date('2026-11-28T12:00:00Z');
const corpo = (c: unknown) => novaVersaoSchema.parse(c);

describe('ChecklistVersoesService', () => {
  let repo: {
    vigente: ReturnType<typeof vi.fn>;
    porId: ReturnType<typeof vi.fn>;
    versoes: ReturnType<typeof vi.fn>;
    criarVersao: ReturnType<typeof vi.fn>;
  };
  let servico: ChecklistVersoesService;
  let gravado: ModeloCompleto | null;

  beforeEach(() => {
    gravado = null;
    repo = {
      vigente: vi.fn(async () => modeloFalso()),
      porId: vi.fn(async (id: string) =>
        id === MODELO_ID ? modeloFalso() : id === gravado?.id ? gravado : null,
      ),
      versoes: vi.fn().mockResolvedValue([]),
      criarVersao: vi.fn(async (plano: PlanoVersao) => {
        gravado = modeloFalso({ id: plano.modelo.id, versao: plano.modelo.versao });
        return 'criada';
      }),
    };
    servico = new ChecklistVersoesService(repo as unknown as ChecklistVersoesRepositorio);
  });

  it('configuração vigente e 404 sem modelo', async () => {
    expect((await servico.configuracao()).perguntas).toHaveLength(3);
    repo.vigente.mockResolvedValueOnce(null);
    await expect(servico.configuracao()).rejects.toBeInstanceOf(NotFoundException);
  });

  it('versões e 404 para código sem versões', async () => {
    await expect(servico.versoes('xpto')).rejects.toBeInstanceOf(NotFoundException);
    repo.versoes.mockResolvedValueOnce([{ id: MODELO_ID, versao: 1 }]);
    expect(await servico.versoes('c1-semanal')).toHaveLength(1);
  });

  it('grava a versão N+1 com auditoria e o diff', async () => {
    const r = await servico.novaVersao(
      MODELO_ID,
      corpo({
        versaoBase: 1,
        fotos: [{ id: F_TRASEIRA, ativo: false }],
        perguntas: [
          {
            id: P_PNEUS,
            rotulo: 'Pneus em bom estado?',
            ativo: true,
            abreChamado: true,
            categoriaChamado: 'Pneu',
          },
          {
            rotulo: 'Luz de alerta acesa?',
            ativo: true,
            abreChamado: true,
            categoriaChamado: 'Luz de alerta',
          },
        ],
      }),
      'sub-g',
      AGORA,
      idsSequenciais(),
    );
    expect(r.versao).toBe(2);
    const [plano, auditoria] = repo.criarVersao.mock.calls[0]!;
    expect(plano).toMatchObject({ anteriorId: MODELO_ID, versaoBase: 1, modelo: { versao: 2 } });
    expect(auditoria).toEqual({
      atorId: 'sub-g',
      acao: 'checklist_modelo.versionado',
      entidade: 'checklist_modelo',
      entidadeId: plano.modelo.id,
      dados: {
        codigo: 'c1-semanal',
        de: { id: MODELO_ID, versao: 1 },
        para: { id: plano.modelo.id, versao: 2 },
        diff: {
          fotos: { ligadas: [], desligadas: ['Traseira'] },
          perguntas: {
            criadas: ['Luz de alerta acesa?'],
            ligadas: [],
            desligadas: [],
            alteradas: ['Pneus em bom estado?'],
          },
        },
        resumo: [
          'Foto desligada: Traseira',
          'Pergunta nova: Luz de alerta acesa?',
          'Pergunta alterada: Pneus em bom estado?',
        ],
      },
    });
  });

  it('versão base velha, modelo inativo ou corrida no banco = 409', async () => {
    const mudanca = { versaoBase: 1, fotos: [{ id: F_TRASEIRA, ativo: false }] };
    await expect(
      servico.novaVersao(MODELO_ID, corpo({ ...mudanca, versaoBase: 3 }), 's'),
    ).rejects.toThrow(new ConflictException(MSG_CONFLITO));
    repo.porId.mockResolvedValueOnce(modeloFalso({ ativo: false }));
    await expect(servico.novaVersao(MODELO_ID, corpo(mudanca), 's')).rejects.toBeInstanceOf(
      ConflictException,
    );
    repo.criarVersao.mockResolvedValueOnce('conflito');
    await expect(servico.novaVersao(MODELO_ID, corpo(mudanca), 's')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      servico.novaVersao('00000000-0000-4000-8000-000000000000', corpo(mudanca), 's'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('400 com as mensagens: painel desligado, pergunta sem categoria, nada mudou, id de fora', async () => {
    const erro = await servico
      .novaVersao(
        MODELO_ID,
        corpo({
          versaoBase: 1,
          fotos: [{ id: F_PAINEL, ativo: false }],
          perguntas: [
            {
              id: P_BARULHO,
              rotulo: 'Algum barulho ou defeito?',
              ativo: true,
              categoriaChamado: null,
            },
          ],
        }),
        's',
      )
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(BadRequestException);
    expect((erro as BadRequestException).getResponse()).toMatchObject({
      mensagens: [
        'A foto do painel não pode ser desligada: é dela que a IA lê o hodômetro.',
        'Escolha a categoria do chamado de: Algum barulho ou defeito?.',
      ],
    });
    const semMudanca = await servico
      .novaVersao(MODELO_ID, corpo({ versaoBase: 1 }), 's')
      .catch((e: unknown) => e);
    expect((semMudanca as BadRequestException).getResponse()).toMatchObject({
      mensagens: [MSG_SEM_MUDANCA],
    });
    await expect(
      servico.novaVersao(
        MODELO_ID,
        corpo({
          versaoBase: 1,
          fotos: [{ id: '00000000-0000-4000-8000-000000000009', ativo: true }],
        }),
        's',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.criarVersao).not.toHaveBeenCalled();
  });

  it('versão criada sumiu na releitura = 404', async () => {
    repo.criarVersao.mockResolvedValueOnce('criada');
    await expect(
      servico.novaVersao(
        MODELO_ID,
        corpo({ versaoBase: 1, fotos: [{ id: F_TRASEIRA, ativo: false }] }),
        's',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
