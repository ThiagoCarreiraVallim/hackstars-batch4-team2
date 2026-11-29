import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria, fotoFalsa } from '../__fixtures__/armazenamento';
import { VEICULOS } from '../__fixtures__/cenario';
import { ChamadosRepositorioFalso } from '../__fixtures__/chamados';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { AgenteErro } from '../lib/agente.client';
import {
  ChamadosService,
  MSG_CHAMADO_WHATSAPP_SEM_FOTO,
  MSG_ESCOLHA_RESPONSAVEL,
  msgEvidenciaObrigatoria,
  type AgenteAvisos,
} from './chamados.service';
import {
  atualizarChamadoSchema,
  criarChamadoSchema,
  filtrosChamadosSchema,
  type ChamadoResposta,
} from './chamados.schema';

const AUTOR = 'a0000000-0000-4000-8000-000000000001';
const GESTOR: Autenticado = {
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-gestor',
  nome: 'Gestora Teste',
  papel: 'gestao_frota',
  papeis: ['gestao_frota'],
  escopos: ['chamados:gerir'],
};
const CONDUTOR: Autenticado = {
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-condutor',
  nome: 'Condutor Teste',
  papel: 'condutor',
  papeis: ['condutor'],
  escopos: ['chamados:criar'],
  condutorId: AUTOR,
};

function arquivo(texto: string, tipo: 'foto' | 'video' | 'documento', mimetype: string) {
  const conteudo = Buffer.from(texto);
  return {
    tipo,
    mimetype,
    nome: `${texto}.bin`,
    base64: conteudo.toString('base64'),
    sha256: createHash('sha256').update(conteudo).digest('hex'),
  };
}

describe('ChamadosService', () => {
  let repo: ChamadosRepositorioFalso;
  let mem: ArmazenamentoMemoria;
  let registrar: ReturnType<typeof vi.fn>;
  let agente: { configurado: boolean; enviarNotificacoes: ReturnType<typeof vi.fn> };
  let servico: ChamadosService;
  const agora = new Date('2026-11-28T10:00:00-04:00');

  beforeEach(() => {
    repo = new ChamadosRepositorioFalso();
    repo.pessoas.set(AUTOR, { nome: 'Condutor Teste', telefone: '+5566900000001' });
    mem = new ArmazenamentoMemoria();
    registrar = vi.fn().mockResolvedValue(undefined);
    agente = {
      configurado: true,
      enviarNotificacoes: vi.fn().mockResolvedValue({ aceitos: 1, ignorados: 0 }),
    };
    servico = new ChamadosService(
      repo,
      new EvidenciasService(mem),
      { registrar } as unknown as AuditoriaService,
      agente as unknown as AgenteAvisos,
    );
  });

  const abrir = (dados: Record<string, unknown>, quando = agora, usuario = SERVICO) =>
    servico.abrir(
      criarChamadoSchema.parse({ abertoPor: AUTOR, descricao: 'problema', ...dados }),
      usuario,
      quando,
    ) as Promise<ChamadoResposta>;

  describe('abrir', () => {
    it('foto antiga (contrato do agente) vira evidência, protocolo e histórico; é idempotente', async () => {
      const foto = await fotoFalsa('pneu');
      const dados = {
        veiculoId: VEICULOS.polo,
        categoria: 'pneus',
        prioridade: 'alta',
        descricao: 'pneu furado na BR-163',
        foto,
        origem: 'whatsapp',
        idMensagem: 'w1',
      };
      const c = await abrir(dados);
      expect(c).toMatchObject({
        temFoto: true,
        fotoSha256: foto.sha256,
        canal: 'whatsapp',
        protocolo: 'OS-20261128-0001',
        etapa: 'novo',
        categoriaNome: 'Pneu',
        prioridade: 'media',
        slaHoras: 72,
        prazoDias: 3,
      });
      expect(c.prazoEm.toISOString()).toBe(new Date('2026-12-01T10:00:00-04:00').toISOString());
      expect(c.evidencias).toEqual([
        expect.objectContaining({ tipo: 'foto', sha256: foto.sha256 }),
      ]);
      expect(c.historico[0]).toMatchObject({
        paraEtapa: 'novo',
        texto: 'Aberto por WhatsApp com 1 evidência',
      });
      expect([...mem.objetos.keys()]).toEqual([`chamados/${c.id}/${foto.sha256}.jpg`]);
      const evento = registrar.mock.calls[0]![0];
      expect(evento).toMatchObject({
        acao: 'chamado.aberto',
        entidadeId: c.id,
        dados: { protocolo: 'OS-20261128-0001', sha256: [foto.sha256] },
      });
      expect(JSON.stringify(evento)).not.toContain('BR-163');

      expect(
        await servico.abrir(
          criarChamadoSchema.parse({ abertoPor: AUTOR, ...dados }),
          SERVICO,
          agora,
        ),
      ).toBeInstanceOf(Repetido);
      expect(repo.linhas).toHaveLength(1);
    });

    it('foto + vídeo gravam 2 evidências e 2 objetos no storage', async () => {
      const c = await abrir({
        categoria: 'Lataria',
        origem: 'formulario',
        evidencias: [
          arquivo('amassado', 'foto', 'image/jpeg'),
          arquivo('video-do-dano', 'video', 'video/mp4'),
        ],
      });
      expect(c.evidencias.map((e) => e.tipo)).toEqual(['foto', 'video']);
      expect(mem.objetos.size).toBe(2);
      expect([...mem.objetos.keys()].some((k) => k.endsWith('.mp4'))).toBe(true);
      expect(c.historico[0]!.texto).toBe('Aberto por App com 2 evidências');
    });

    it('SHA-256 errado é 400 e não grava', async () => {
      const ruim = { ...arquivo('x', 'documento', 'application/pdf'), sha256: 'f'.repeat(64) };
      await expect(abrir({ categoria: 'Outro', evidencias: [ruim] })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repo.linhas).toHaveLength(0);
    });

    it('mais de 5 arquivos (foto antiga + 5) é 400', async () => {
      const evidencias = [1, 2, 3, 4, 5].map((i) => arquivo(`f${i}`, 'foto', 'image/png'));
      expect(
        criarChamadoSchema.safeParse({
          abertoPor: AUTOR,
          categoria: 'x',
          descricao: 'y',
          evidencias: [...evidencias, evidencias[0]],
        }).success,
      ).toBe(false);
      await expect(
        abrir({ categoria: 'Outro', foto: await fotoFalsa(), evidencias }),
      ).rejects.toThrow('no máximo 5');
    });

    it('Pneu sem evidência pelo app é 400; pelo WhatsApp vale a regra da foto', async () => {
      await expect(abrir({ categoria: 'Pneu', origem: 'formulario' })).rejects.toThrow(
        msgEvidenciaObrigatoria('Pneu'),
      );
      const erro = await abrir({
        categoria: 'funilaria',
        origem: 'whatsapp',
        idMensagem: 'w9',
      }).catch((e: unknown) => e);
      expect((erro as BadRequestException).message).toBe(MSG_CHAMADO_WHATSAPP_SEM_FOTO);
      expect(registrar).not.toHaveBeenCalled();
      expect(await abrir({ categoria: 'Freio', origem: 'web' })).toMatchObject({
        prioridade: 'alta',
        temFoto: false,
        evidencias: [],
      });
    });

    it('protocolo segue o maior código do dia (atendimentos e OS) e recomeça no dia seguinte', async () => {
      repo.codigosExternos.push('OS-20261130-0003');
      const noite = await abrir({ categoria: 'Outro' }, new Date('2026-11-30T23:30:00-04:00'));
      expect(noite.protocolo).toBe('OS-20261130-0004');
      const madrugada = await abrir({ categoria: 'Outro' }, new Date('2026-12-01T00:10:00-04:00'));
      expect(madrugada.protocolo).toBe('OS-20261201-0001');
      const dia31 = await abrir({ categoria: 'Outro' }, new Date('2026-12-31T23:59:00-04:00'));
      expect(dia31.protocolo).toBe('OS-20261231-0001');
    });

    it('protocolo duplicado tenta de novo até 3 vezes', async () => {
      repo.falhasDeProtocolo = 2;
      expect((await abrir({ categoria: 'Outro' })).protocolo).toMatch(/^OS-20261128-\d{4}$/);
      repo.falhasDeProtocolo = 3;
      await expect(abrir({ categoria: 'Outro' })).rejects.toBeInstanceOf(ConflictException);
    });

    it('erro do banco que não é de protocolo sobe direto', async () => {
      vi.spyOn(repo, 'criar').mockRejectedValueOnce(new Error('falhou'));
      await expect(abrir({ categoria: 'Outro' })).rejects.toThrow('falhou');
    });
  });

  describe('atualizar (PATCH)', () => {
    const patch = (id: string, corpo: Record<string, unknown>, quando = agora) =>
      servico.atualizar(id, atualizarChamadoSchema.parse(corpo), GESTOR, quando);

    it('tratar sem responsável é 422; novo → resolvido é 409', async () => {
      const c = await abrir({ categoria: 'Outro' });
      await expect(patch(c.id, { status: 'em_tratamento' })).rejects.toThrow(
        new UnprocessableEntityException(MSG_ESCOLHA_RESPONSAVEL),
      );
      await expect(patch(c.id, { status: 'resolvido' })).rejects.toThrow(
        'O chamado está novo e não pode ir para resolvido.',
      );
      await expect(patch(c.id, { status: 'resolvido' })).rejects.toBeInstanceOf(ConflictException);
      expect(agente.enviarNotificacoes).not.toHaveBeenCalled();
    });

    it('tratar, resolver e reabrir gravam histórico, auditoria e avisam o autor uma vez cada', async () => {
      const c = await abrir({ categoria: 'Outro' });
      registrar.mockClear();
      const tratado = await patch(c.id, { status: 'em_tratamento', responsavel: 'Borracharia' });
      expect(tratado).toMatchObject({
        etapa: 'em_tratamento',
        status: 'em_andamento',
        responsavel: 'Borracharia',
        emTratamentoEm: agora,
      });
      expect(tratado.historico.at(-1)).toMatchObject({
        deEtapa: 'novo',
        paraEtapa: 'em_tratamento',
        atorNome: 'Gestora Teste',
        texto: 'Em tratamento: Borracharia',
      });
      expect(registrar.mock.calls[0]![0]).toMatchObject({
        acao: 'chamado.atualizado',
        atorId: 'sub-gestor',
        dados: { de: 'novo', para: 'em_tratamento', responsavel: 'Borracharia' },
      });
      expect(agente.enviarNotificacoes).toHaveBeenCalledTimes(1);
      const [aviso] = agente.enviarNotificacoes.mock.calls[0]![0];
      expect(aviso).toMatchObject({
        idEvento: expect.stringMatching(new RegExp(`^chamado:${c.id}:[0-9a-f-]{36}$`)),
        tipo: 'chamado_atualizado',
        pessoaId: AUTOR,
        telefone: '+5566900000001',
        dados: { protocolo: c.protocolo, status: 'em_tratamento', responsavel: 'Borracharia' },
      });
      // o telefone só vai para o agente, nunca para a auditoria
      expect(JSON.stringify(registrar.mock.calls)).not.toContain('+5566900000001');

      const resolvido = await patch(c.id, { status: 'resolvido' });
      expect(resolvido).toMatchObject({ etapa: 'resolvido', resolvidoEm: agora });
      expect(resolvido.historico.at(-1)!.texto).toBe('Resolvido');

      const reaberto = await patch(c.id, { status: 'em_tratamento', observacao: 'voltou a vazar' });
      expect(reaberto).toMatchObject({ etapa: 'em_tratamento', resolvidoEm: null });
      expect(reaberto.historico.at(-1)!.texto).toBe(
        'Reaberto. Em tratamento: Borracharia. voltou a vazar',
      );
      const ids = agente.enviarNotificacoes.mock.calls.map((c) => c[0][0].idEvento);
      expect(new Set(ids).size).toBe(3);
    });

    it('trocar só o responsável grava histórico e auditoria, sem aviso', async () => {
      const c = await abrir({ categoria: 'Outro' });
      await patch(c.id, { status: 'em_tratamento', responsavel: 'Oficina interna' });
      agente.enviarNotificacoes.mockClear();
      const r = await patch(c.id, { responsavel: 'Oficina da locadora' });
      expect(r.historico.at(-1)).toMatchObject({
        texto: 'Responsável: Oficina da locadora',
        deEtapa: null,
        responsavel: 'Oficina da locadora',
      });
      expect(agente.enviarNotificacoes).not.toHaveBeenCalled();
      // nada muda: devolve como está, sem histórico novo
      const igual = await patch(c.id, { status: 'em_tratamento' });
      expect(igual.historico).toHaveLength(r.historico.length);
    });

    it('falha do agente não derruba o PATCH; sem token ou sem telefone não envia', async () => {
      const c = await abrir({ categoria: 'Outro' });
      agente.enviarNotificacoes.mockRejectedValueOnce(new AgenteErro(502, 'Agente indisponível'));
      expect(
        await patch(c.id, { status: 'em_tratamento', responsavel: 'Borracharia' }),
      ).toMatchObject({ etapa: 'em_tratamento' });
      agente.enviarNotificacoes.mockRejectedValueOnce(new Error('rede'));
      expect(await patch(c.id, { status: 'resolvido' })).toMatchObject({ etapa: 'resolvido' });

      agente.enviarNotificacoes.mockClear();
      agente.configurado = false;
      await patch(c.id, { status: 'em_tratamento' });
      expect(agente.enviarNotificacoes).not.toHaveBeenCalled();

      agente.configurado = true;
      const semCadastro = await abrir({ categoria: 'Outro', abertoPor: 'Visitante' });
      await patch(semCadastro.id, { status: 'em_tratamento', responsavel: 'Gestor de frota' });
      expect(agente.enviarNotificacoes).not.toHaveBeenCalled();
    });

    it('chamado que não existe é 404', async () => {
      await expect(
        patch('b0000000-0000-4000-8000-000000000999', { status: 'resolvido' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('evidências e listagem', () => {
    it('arquivo para quem gere ou para o autor; outros 403; inexistente 404', async () => {
      const c = await abrir({
        categoria: 'Outro',
        evidencias: [arquivo('nota', 'documento', 'application/pdf')],
      });
      const ev = c.evidencias[0]!;
      expect((await servico.arquivoDaEvidencia(c.id, ev.id, GESTOR)).mimetype).toBe(
        'application/pdf',
      );
      expect((await servico.arquivoDaEvidencia(c.id, ev.id, CONDUTOR)).conteudo.toString()).toBe(
        'nota',
      );
      // fora da área da sessão (C4) nem aparece
      await expect(
        servico.arquivoDaEvidencia(c.id, ev.id, { ...CONDUTOR, condutorId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        servico.arquivoDaEvidencia(c.id, 'b0000000-0000-4000-8000-000000000999', GESTOR),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lista por etapa e atraso com relógio fixo', async () => {
      const c = await abrir({ categoria: 'Freio' });
      const lista = (q: Record<string, unknown>, quando: Date) =>
        servico.listar(filtrosChamadosSchema.parse(q), GESTOR, quando);
      const noPrazo = new Date(c.prazoEm.getTime());
      const depois = new Date(c.prazoEm.getTime() + 1);
      expect(await lista({ etapa: 'novo', atrasado: 'true' }, noPrazo)).toHaveLength(0);
      expect(await lista({ etapa: 'novo', atrasado: 'true' }, depois)).toHaveLength(1);
      expect(await lista({ etapa: 'resolvido' }, depois)).toHaveLength(0);
      expect(await servico.categorias()).toHaveLength(11);
      expect((await servico.detalhe(c.id, GESTOR, depois)).atrasado).toBe(true);
    });
  });

  describe('escopo C4', () => {
    const FILIAL = 'f0000000-0000-4000-8000-000000000001';
    const OUTRA = 'f0000000-0000-4000-8000-000000000002';
    const SETOR = 'd0000000-0000-4000-8000-000000000001';
    const OUTRO_SETOR = 'd0000000-0000-4000-8000-000000000002';
    const GESTOR_FILIAL: Autenticado = {
      ...GESTOR,
      logtoId: 'sub-gestor-filial',
      papel: 'gestor_filial',
      papeis: ['gestor_filial'],
      filialId: FILIAL,
      departamentoIds: [SETOR],
    };

    beforeEach(() => {
      repo.areas.set(VEICULOS.polo, { filialId: FILIAL, departamentoId: SETOR });
      repo.areas.set(VEICULOS.uno, { filialId: FILIAL, departamentoId: OUTRO_SETOR });
      repo.areas.set(VEICULOS.hilux, { filialId: OUTRA, departamentoId: SETOR });
    });

    it('gestor de filial vê só a filial e os setores dele; fora deles é 404', async () => {
      const noSetor = await abrir({ categoria: 'Freio', veiculoId: VEICULOS.polo });
      const outroSetor = await abrir({ categoria: 'Freio', veiculoId: VEICULOS.uno });
      const outraFilial = await abrir({ categoria: 'Freio', veiculoId: VEICULOS.hilux });
      const lista = (q: Record<string, unknown> = {}) =>
        servico.listar(filtrosChamadosSchema.parse(q), GESTOR_FILIAL, agora);

      expect((await lista()).map((c) => c.id)).toEqual([noSetor.id]);
      expect(await lista({ filialId: OUTRA })).toEqual([]);
      expect((await servico.listar(filtrosChamadosSchema.parse({}), GESTOR, agora)).length).toBe(3);
      expect((await servico.detalhe(noSetor.id, GESTOR_FILIAL)).id).toBe(noSetor.id);
      for (const c of [outroSetor, outraFilial]) {
        await expect(servico.detalhe(c.id, GESTOR_FILIAL)).rejects.toBeInstanceOf(
          NotFoundException,
        );
        await expect(
          servico.atualizar(
            c.id,
            atualizarChamadoSchema.parse({ responsavel: 'Borracharia' }),
            GESTOR_FILIAL,
          ),
        ).rejects.toBeInstanceOf(NotFoundException);
      }
    });

    it('quem abriu sempre vê o próprio chamado; sem gerir não baixa evidência alheia', async () => {
      const meu = await abrir({
        categoria: 'Outro',
        veiculoId: VEICULOS.hilux,
        evidencias: [arquivo('nota', 'documento', 'application/pdf')],
      });
      const condutor = { ...CONDUTOR, filialId: FILIAL };
      const lista = await servico.listar(
        filtrosChamadosSchema.parse({ abertoPor: AUTOR }),
        condutor,
        agora,
      );
      expect(lista.map((c) => c.id)).toEqual([meu.id]);
      expect((await servico.detalhe(meu.id, condutor)).id).toBe(meu.id);

      const daFilial = await abrir({
        categoria: 'Outro',
        abertoPor: 'Outra pessoa',
        veiculoId: VEICULOS.polo,
        evidencias: [arquivo('outra', 'documento', 'application/pdf')],
      });
      await expect(
        servico.arquivoDaEvidencia(daFilial.id, daFilial.evidencias[0]!.id, condutor),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
