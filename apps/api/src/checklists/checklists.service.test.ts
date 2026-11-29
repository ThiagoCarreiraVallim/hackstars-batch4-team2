import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria, fotoFalsa } from '../__fixtures__/armazenamento';
import { NAO_EXISTE, PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { montarSemanal } from '../__fixtures__/checklist-semanal';
import { ChecklistsRepositorioFalso, MODELO_FALSO } from '../__fixtures__/checklists';
import { ChamadosRepositorioFalso } from '../__fixtures__/chamados';
import { ChecklistModelosRepositorioFalso } from '../__fixtures__/checklist-modelos';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { ChamadosService } from '../chamados/chamados.service';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { ChecklistsService, posicaoDaFoto } from './checklists.service';
import { criarChecklistSchema } from './checklists.schema';

const AGORA = new Date('2026-11-28T12:00:00Z');

describe('ChecklistsService', () => {
  let repo: ChecklistsRepositorioFalso;
  let mem: ArmazenamentoMemoria;
  let registrar: ReturnType<typeof vi.fn>;
  // politicaInicio = AGORA: o prazo de sexta 27/11 não conta, então a entrega é no prazo
  const criar = (prime: unknown = null, politicaInicio: Date | undefined = AGORA) =>
    new ChecklistsService(
      repo,
      new EvidenciasService(mem),
      { registrar } as unknown as AuditoriaService,
      montarSemanal({ prime, checklists: repo, registrar, politica: { politicaInicio } }).servico,
    );

  beforeEach(() => {
    repo = new ChecklistsRepositorioFalso();
    mem = new ArmazenamentoMemoria();
    registrar = vi.fn().mockResolvedValue(undefined);
  });

  const fotos5 = () => Promise.all(['f', 'ld', 'le', 't', 'p'].map((t) => fotoFalsa(t)));

  it('5 fotos na ordem do C1, km do veículo, pendente de revisão; idempotente', async () => {
    const servico = criar();
    const dados = criarChecklistSchema.parse({
      veiculoId: VEICULOS.polo,
      condutorId: PESSOAS.thiago,
      itensNok: ['pneu dianteiro'],
      fotos: await fotos5(),
      origem: 'whatsapp',
      idMensagem: 'w6',
    });
    const ck = (await servico.registrar(dados, 'servico', AGORA)) as Awaited<
      ReturnType<typeof repo.criar>
    > & {
      liberacao: unknown;
    };
    expect(ck.fotos.map((f) => f.posicao)).toEqual(
      MODELO_FALSO.fotosExigidas.map((f) => f.posicao),
    );
    expect(ck.fotos.every((f) => f.validacaoIa === 'pendente')).toBe(true);
    expect(ck).toMatchObject({
      km: 18_240,
      revisao: 'pendente',
      modeloId: MODELO_FALSO.id,
      liberacao: null,
    });
    expect(repo.kms).toEqual([]); // km não informado não vira registro
    expect(mem.objetos.size).toBe(5);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'checklist.registrado' }),
    );
    expect(await servico.registrar(dados, 'servico', AGORA)).toBeInstanceOf(Repetido);
  });

  it('libera na hora o cartão travado por checklist (Prime opcional)', async () => {
    const liberarAbastecimento = vi.fn().mockResolvedValue({ bloqueado: false });
    const servico = criar({ liberarAbastecimento });
    const ck = (await servico.registrar(
      criarChecklistSchema.parse({
        veiculoId: VEICULOS.strada,
        condutorId: PESSOAS.maria,
        km: 31_900,
      }),
      'servico',
      AGORA,
    )) as { liberacao: unknown };
    expect(ck.liberacao).toEqual({ cartao: 'liberado', motivo: 'Checklist em dia.', prime: true });
    expect(liberarAbastecimento).toHaveBeenCalledWith('SBR2C34');
    expect(repo.veiculos[1]).toMatchObject({ cartaoStatus: 'liberado', cartaoMotivo: null });
    expect(repo.kms).toEqual([31_900]);
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'cartao.liberado' }));
  });

  it('Prime fora do ar: evento com falha e cartão mantido; bloqueio manual não é mexido', async () => {
    const servico = criar({
      liberarAbastecimento: vi.fn().mockRejectedValue(new Error('timeout')),
    });
    const ck = (await servico.registrar(
      criarChecklistSchema.parse({ veiculoId: VEICULOS.strada, condutorId: PESSOAS.maria }),
      'servico',
      AGORA,
    )) as { liberacao: { cartao: string } };
    expect(ck.liberacao.cartao).toBe('mantido');
    expect(repo.eventos[0]).toMatchObject({ sucesso: false, respostaPrime: { erro: 'timeout' } });

    const manual = (await criar().registrar(
      criarChecklistSchema.parse({ veiculoId: VEICULOS.uno, condutorId: PESSOAS.maria }),
      'servico',
      AGORA,
    )) as { liberacao: { cartao: string } };
    expect(manual.liberacao.cartao).toBe('mantido');
    expect(repo.veiculos[2]!.cartaoStatus).toBe('bloqueado');
  });

  it('sem Prime configurado: libera só no banco', async () => {
    const ck = (await criar().registrar(
      criarChecklistSchema.parse({ veiculoId: VEICULOS.strada, condutorId: PESSOAS.maria }),
      'servico',
      AGORA,
    )) as { liberacao: unknown };
    expect(ck.liberacao).toMatchObject({ cartao: 'liberado', prime: false });
    expect(repo.eventos[0]!.respostaPrime).toEqual({ prime: 'nao_configurado' });
  });

  it('404: veículo ou modelo inexistente; foto com hash errado é 400', async () => {
    const servico = criar();
    await expect(
      servico.registrar(
        criarChecklistSchema.parse({ veiculoId: NAO_EXISTE, condutorId: PESSOAS.maria }),
        'x',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      servico.registrar(
        criarChecklistSchema.parse({
          veiculoId: VEICULOS.polo,
          condutorId: PESSOAS.thiago,
          modeloId: NAO_EXISTE,
        }),
        'x',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    const foto = await fotoFalsa();
    await expect(
      servico.registrar(
        criarChecklistSchema.parse({
          veiculoId: VEICULOS.polo,
          condutorId: PESSOAS.thiago,
          fotos: [{ ...foto, sha256: 'a'.repeat(64) }],
        }),
        'x',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('upload multipart, download, revisão com dano e consultas', async () => {
    const servico = criar();
    const ck = (await servico.registrar(
      criarChecklistSchema.parse({ veiculoId: VEICULOS.polo, condutorId: PESSOAS.thiago }),
      'servico',
      AGORA,
    )) as { id: string };
    const buffer = Buffer.from('pneu');
    const foto = await servico.enviarFoto(
      ck.id,
      { buffer, mimetype: 'image/jpeg', size: 4 },
      { posicao: 'pneus' },
      'x',
    );
    expect(foto).toMatchObject({ posicao: 'pneus', validacaoIa: 'pendente' });
    const repetida = await servico.enviarFoto(
      ck.id,
      { buffer, mimetype: 'image/jpeg', size: 4 },
      { posicao: 'pneus' },
      'x',
    );
    expect(repetida.id).toBe(foto.id);
    await expect(
      servico.enviarFoto(ck.id, undefined, { posicao: 'pneus' }, 'x'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await servico.arquivoDaFoto(foto.id)).conteudo.toString()).toBe('pneu');
    await expect(servico.arquivoDaFoto(NAO_EXISTE)).rejects.toBeInstanceOf(NotFoundException);

    const revisado = await servico.revisar(
      ck.id,
      {
        situacao: 'aprovado',
        danos: [{ descricao: 'risco na porta', posicao: 'lateral_direita' }],
      },
      'sub-lucas',
    );
    expect(revisado).toMatchObject({ revisao: 'aprovado', revisadoPor: 'sub-lucas' });
    expect(revisado.danos).toHaveLength(1);
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'dano.apontado' }));
    await expect(
      servico.revisar(NAO_EXISTE, { situacao: 'aprovado', danos: [] }, 'x'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect((await servico.ultimo(VEICULOS.polo)).id).toBe(ck.id);
    await expect(servico.ultimo(VEICULOS.uno)).rejects.toBeInstanceOf(NotFoundException);
    expect(await servico.listar({ revisao: 'aprovado', limite: 10, offset: 0 })).toHaveLength(1);
  });

  it('#86: tokens da pré-validação vão para aplicarTokens; a contagem de reprovadas vai na auditoria', async () => {
    const aplicarTokens = vi.fn().mockResolvedValue(1);
    const servico = new ChecklistsService(
      repo,
      new EvidenciasService(mem),
      { registrar } as unknown as AuditoriaService,
      montarSemanal({ checklists: repo, registrar, politica: { politicaInicio: AGORA } }).servico,
      undefined,
      undefined,
      { aplicarTokens } as never,
    );
    const [frente, traseira] = await Promise.all([fotoFalsa('frente'), fotoFalsa('traseira')]);
    const ck = (await servico.registrar(
      criarChecklistSchema.parse({
        veiculoId: VEICULOS.polo,
        condutorId: PESSOAS.thiago,
        fotos: [
          { ...frente, posicao: 'frente', validacaoToken: 'tok-frente' },
          { ...traseira, posicao: 'traseira' },
        ],
        preValidacoesReprovadas: 2,
      }),
      'servico',
      AGORA,
    )) as { id: string; fotos: { id: string; posicao: string }[] };
    const enviadas = aplicarTokens.mock.calls[0]![0] as { id: string; validacaoToken?: string }[];
    expect(enviadas.map((f) => [f.id, f.validacaoToken])).toEqual([
      [ck.fotos.find((f) => f.posicao === 'frente')!.id, 'tok-frente'],
      [ck.fotos.find((f) => f.posicao === 'traseira')!.id, undefined],
    ]);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'checklist.registrado',
        dados: expect.objectContaining({ preValidacoesReprovadas: 2, fotosPreValidadas: 1 }),
      }),
    );

    // multipart com token; falha ao aplicar não derruba o envio
    aplicarTokens.mockRejectedValueOnce(new Error('db'));
    const foto = await servico.enviarFoto(
      ck.id,
      { buffer: Buffer.from('pneu'), mimetype: 'image/jpeg', size: 4 },
      { posicao: 'pneus', validacaoToken: 'tok-pneu' },
      'x',
    );
    expect(aplicarTokens.mock.calls[1]![0]).toEqual([
      expect.objectContaining({ id: foto.id, checklistId: ck.id, validacaoToken: 'tok-pneu' }),
    ]);

    // sem token nenhum, nem chama
    aplicarTokens.mockClear();
    await servico.enviarFoto(
      ck.id,
      { buffer: Buffer.from('outra'), mimetype: 'image/jpeg', size: 5 },
      { posicao: 'pneus' },
      'x',
    );
    expect(aplicarTokens).not.toHaveBeenCalled();
  });

  it('posicaoDaFoto: informada, do modelo ou extra', () => {
    expect(posicaoDaFoto({ posicao: 'traseira' }, 0, MODELO_FALSO).fotoExigidaId).toBe(
      MODELO_FALSO.fotosExigidas[3]!.id,
    );
    expect(posicaoDaFoto({}, 1, MODELO_FALSO).posicao).toBe('lateral_direita');
    expect(posicaoDaFoto({}, 7, MODELO_FALSO)).toEqual({ posicao: 'extra_8', fotoExigidaId: null });
    expect(posicaoDaFoto({}, 0, null).posicao).toBe('extra_1');
  });
});

describe('ChecklistsService: chamados das respostas Sim/Não', () => {
  it('Pneus = Não e Luz = Sim abrem 2 chamados com a foto certa; falha não desfaz', async () => {
    const repo = new ChecklistsRepositorioFalso();
    const mem = new ArmazenamentoMemoria();
    const registrar = vi.fn().mockResolvedValue(undefined);
    const evidencias = new EvidenciasService(mem);
    const auditoria = { registrar } as unknown as AuditoriaService;
    const chamadosRepo = new ChamadosRepositorioFalso();
    const chamados = new ChamadosService(chamadosRepo, evidencias, auditoria, {
      configurado: false,
      enviarNotificacoes: vi.fn(),
    });
    const servico = new ChecklistsService(
      repo,
      evidencias,
      auditoria,
      montarSemanal({
        prime: null,
        checklists: repo,
        registrar,
        politica: { politicaInicio: AGORA },
      }).servico,
      chamados,
      new ChecklistModelosRepositorioFalso(),
    );
    const fotos = await Promise.all(['f', 'ld', 'le', 't', 'p'].map((x) => fotoFalsa(x)));
    const ck = (await servico.registrar(
      criarChecklistSchema.parse({
        veiculoId: VEICULOS.polo,
        condutorId: PESSOAS.thiago,
        fotos,
        respostas: [
          { item: 'barulho_defeito', valor: 'nao' },
          { item: 'luz_alerta', valor: 'sim' },
          { item: 'pneus_bom_estado', valor: 'nao' },
        ],
      }),
      'sub-1',
      AGORA,
    )) as { chamadosAbertos: { categoria: string; protocolo: string | null }[] };
    expect(ck.chamadosAbertos.map((c) => [c.categoria, c.protocolo])).toEqual([
      ['Luz de alerta', expect.stringMatching(/^OS-\d{8}-0001$/)],
      ['Pneu', expect.stringMatching(/^OS-\d{8}-0002$/)],
    ]);
    expect(chamadosRepo.linhas.map((c) => [c.categoria, c.fotoSha256, c.abertoPor])).toEqual([
      ['Luz de alerta', fotos[4]!.sha256, PESSOAS.thiago],
      ['Pneu', fotos[0]!.sha256, PESSOAS.thiago],
    ]);

    vi.spyOn(chamados, 'abrir').mockRejectedValue(new Error('banco fora'));
    const falha = (await servico.registrar(
      criarChecklistSchema.parse({
        veiculoId: VEICULOS.polo,
        condutorId: PESSOAS.thiago,
        respostas: [{ item: 'luz_alerta', valor: 'sim' }],
      }),
      'sub-1',
      AGORA,
    )) as { id: string; chamadosAbertos: unknown[] };
    expect(falha.chamadosAbertos).toEqual([]);
    expect(repo.linhas.some((l) => l.id === falha.id)).toBe(true);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'checklist.chamado_falhou',
        dados: { categoria: 'Luz de alerta' },
      }),
    );
  });
});
