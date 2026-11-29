// Casos de borda do service (o fluxo feliz está em emprestimos.controller.test.ts).
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AvisosEmprestimoFalso,
  ChecklistsDoEmprestimoFalso,
  EmprestimosRepositorioFalso,
  IDS,
} from '../__fixtures__/emprestimos';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { EmprestimosService, MSG, gestoresDoSetor } from './emprestimos.service';

const P = IDS.pessoas;
const D = IDS.deptos;
const V = IDS.veiculos;
const AGORA = new Date('2025-11-28T12:00:00-04:00');

const sessao = (papeis: string[], extra: Partial<Autenticado> = {}): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  usuarioId: null,
  logtoId: 'sub',
  nome: 'Teste',
  papeis,
  filialId: IDS.filiais.sinop,
  departamentoIds: [],
  ...extra,
});
const marta = sessao(['gestor_filial'], {
  usuarioId: IDS.usuarios.marta,
  logtoId: 'sub-marta',
  nome: 'Marta Silva',
  condutorId: P.marta,
  departamentoIds: [D.servicos],
});
const frota = sessao(['gestao_frota'], { nome: 'Ana Rocha' });

describe('EmprestimosService', () => {
  let repo: EmprestimosRepositorioFalso;
  let checklists: ChecklistsDoEmprestimoFalso;
  let avisos: AvisosEmprestimoFalso;
  let auditoria: { registrar: ReturnType<typeof vi.fn> };
  let s: EmprestimosService;

  const pedir = (u = marta, condutorId: string = P.rita) =>
    s.criar(
      u,
      { veiculoId: V.strada, paraDepartamentoId: D.servicos, condutorId, dias: 2, motivo: 'Campo' },
      AGORA,
    );

  beforeEach(() => {
    repo = new EmprestimosRepositorioFalso();
    checklists = new ChecklistsDoEmprestimoFalso(repo);
    avisos = new AvisosEmprestimoFalso();
    auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
    s = new EmprestimosService(repo, checklists, avisos, auditoria as unknown as AuditoriaService);
  });

  it('quem não tem celular fica de fora do aviso e vai para a auditoria', async () => {
    const e = await pedir();
    await s.autorizar(frota, e.id, { aprovado: true }, AGORA);
    await s.designar(
      sessao(['gestor_filial'], { departamentoIds: [D.comercial] }),
      e.id,
      { etapa: 'saida', executorId: P.joao },
      AGORA,
    );
    auditoria.registrar.mockClear();
    await s.registrarChecklist(
      sessao(['condutor'], { condutorId: P.joao }),
      e.id,
      {
        etapa: 'saida',
        km: 12_345,
        nivelCombustivel: 'C',
        respostas: [
          { item: 'dano_lataria', valor: 'nao' },
          { item: 'pneus_ok', valor: 'sim' },
        ],
        fotos: ['frente', 'traseira'].map((posicao) => ({
          posicao,
          base64: 'AA==',
          mimetype: 'image/jpeg',
          sha256: 'a'.repeat(64),
        })),
      },
      AGORA,
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'emprestimo.aviso_sem_telefone',
        dados: { evento: 'emprestado', pessoaIds: [P.rita] },
      }),
    );
    expect(await s.veiculosEmprestadosPara([D.servicos])).toEqual([
      expect.objectContaining({ veiculoId: V.strada, codigo: 'EMP-0001' }),
    ]);
    expect(await s.veiculosEmprestadosPara([D.pecas])).toEqual([]);
    // devolução prevista = saída + 2 dias
    expect((await repo.porId(e.id))!.devolucaoPrevistaEm!.toISOString()).toBe(
      '2025-11-30T16:00:00.000Z',
    );
  });

  it('autorizado sem gestor no setor dono: o Gestor de Frota é avisado e designa', async () => {
    repo.gestores = repo.gestores.filter((g) => g.pessoaId !== P.paulo);
    const e = await pedir();
    avisos.enviados.length = 0;
    const r = await s.autorizar(frota, e.id, { aprovado: true }, AGORA);
    expect(avisos.enviados.map((a) => a.pessoaId)).toEqual([P.marta, P.ana]);
    expect(r.acoesPermitidas).toEqual(['designar_saida', 'cancelar']);
  });

  it('erros de leitura, permissão e concorrência', async () => {
    await expect(s.listar(sessao(['condutor']), {})).rejects.toThrow(MSG.semLeitura);
    await expect(s.detalhe(frota, P.bia)).rejects.toBeInstanceOf(NotFoundException);
    const e = await pedir();
    await expect(
      s.detalhe(sessao(['gestor_filial'], { departamentoIds: [D.pecas] }), e.id),
    ).rejects.toThrow(MSG.naoESeu);
    await expect(s.equipe(sessao(['condutor']), { departamentoId: D.servicos })).rejects.toThrow(
      MSG.semEquipe,
    );
    await expect(pedir(sessao(['gestor_filial'], { filialId: null }))).rejects.toThrow(
      MSG.semFilial,
    );
    await expect(s.disponiveis(marta, { paraDepartamentoId: D.pecas })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    // outra pessoa mexeu antes
    vi.spyOn(repo, 'atualizar').mockResolvedValueOnce(false);
    await expect(s.autorizar(frota, e.id, { aprovado: true }, AGORA)).rejects.toThrow(MSG.mudou);
  });

  it('sem modelo de checklist ativo: 409; sem condutor na sessão: nenhuma tarefa', async () => {
    const e = await pedir(marta, P.carlos);
    await s.autorizar(frota, e.id, { aprovado: true }, AGORA);
    await s.designar(DESENVOLVIMENTO, e.id, { etapa: 'saida', executorId: P.joao }, AGORA);
    checklists.modeloAtual = null;
    await expect(
      s.registrarChecklist(
        DESENVOLVIMENTO,
        e.id,
        { etapa: 'saida', respostas: [], fotos: [] },
        AGORA,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(await s.tarefas(sessao(['condutor']))).toEqual([]);
    expect(await s.tarefas(sessao(['condutor'], { condutorId: P.joao }))).toEqual([
      expect.objectContaining({ etapa: 'saida', fotosExigidas: [], perguntas: [] }),
    ]);
  });

  it('desenvolvimento pede pela filial do veículo e vê todos os disponíveis', async () => {
    const r = await s.criar(
      DESENVOLVIMENTO,
      {
        veiculoId: V.polo,
        paraDepartamentoId: D.comercial,
        condutorId: P.joao,
        dias: 1,
        motivo: 'x',
      },
      AGORA,
    );
    expect(r).toMatchObject({ filialDestino: { id: IDS.filiais.sinop }, solicitante: null });
    const disp = await s.disponiveis(DESENVOLVIMENTO, {});
    expect(disp.map((v) => v.id)).not.toContain(V.polo);
    expect(disp).toHaveLength(3);
  });

  it('#127: gestor de frota pede para a filial de quem vai usar; diretoria fica de fora', async () => {
    const ana = sessao(['gestao_frota'], { nome: 'Ana Rocha', filialId: null });
    const e = await pedir(ana, P.carlos);
    expect(e).toMatchObject({
      situacao: 'solicitado',
      filialDestino: { id: IDS.filiais.sinop },
      departamentoDestino: { id: D.servicos },
    });
    expect((await s.disponiveis(ana, {})).length).toBeGreaterThan(0);
    const diretoria = sessao(['diretoria']);
    await expect(s.listar(diretoria, {})).rejects.toThrow(MSG.semLeitura);
    await expect(pedir(diretoria)).rejects.toThrow(MSG.soGestorPede);
    await expect(s.disponiveis(diretoria, {})).rejects.toThrow(MSG.soGestorPede);
  });

  it('#127: só o gestor de frota autoriza; o gestor de departamento não', async () => {
    const e = await pedir();
    await expect(s.autorizar(marta, e.id, { aprovado: true }, AGORA)).rejects.toThrow(
      MSG.soFrotaAutoriza,
    );
    await expect(
      s.autorizar(sessao(['diretoria']), e.id, { aprovado: true }, AGORA),
    ).rejects.toThrow(MSG.soFrotaAutoriza);
    await expect(s.autorizar(frota, e.id, { aprovado: true }, AGORA)).resolves.toMatchObject({
      situacao: 'saida_pendente',
    });
  });

  it('gestor sem setor marcado não vê os veículos da própria filial como disponíveis', async () => {
    const disp = await s.disponiveis(sessao(['gestor_filial']), {});
    expect(disp).toEqual([]);
  });

  it('gestoresDoSetor: setores marcados ou a filial inteira', () => {
    const gestores = [
      { pessoaId: 'a', nome: 'A', filialId: 'f1', departamentoIds: ['d1'] },
      { pessoaId: 'b', nome: 'B', filialId: 'f1', departamentoIds: undefined },
      { pessoaId: 'c', nome: 'C', filialId: 'f2', departamentoIds: undefined },
    ];
    expect(gestoresDoSetor(gestores, 'f1', 'd2').map((g) => g.pessoaId)).toEqual(['b']);
    expect(gestoresDoSetor(gestores, 'f1', 'd1').map((g) => g.pessoaId)).toEqual(['a', 'b']);
  });
});
