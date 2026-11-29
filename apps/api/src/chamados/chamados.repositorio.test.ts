// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { SEM_RESTRICAO } from '../comum/escopo-sql';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import {
  ChamadosRepositorioDrizzle,
  STATUS_DA_ETAPA,
  ehUuid,
  paraChamado,
  paraHistorico,
  type LinhaChamado,
} from './chamados.repositorio';
import { filtrosChamadosSchema } from './chamados.schema';

describe('mapeamento do chamado', () => {
  const agora = new Date('2026-11-28T12:00:00-04:00');
  const linha = (c: Partial<LinhaChamado['c']>, extra: Partial<LinhaChamado> = {}) =>
    ({
      c: {
        id: randomUUID(),
        protocolo: 'OS-20261128-0001',
        veiculoId: null,
        abertoPor: 'Visitante',
        canal: 'web',
        categoria: 'mecanica',
        categoriaId: null,
        prioridade: 'media',
        status: 'aberto',
        slaHoras: 24,
        responsavel: null,
        descricao: 'x',
        abertoEm: new Date('2026-11-27T10:00:00-04:00'),
        prazoEm: null,
        emTratamentoEm: null,
        resolvidoEm: null,
        idMensagem: null,
        atendimentoId: null,
        fotoChave: null,
        fotoSha256: null,
        simulado: false,
        criadoEm: agora,
        atualizadoEm: agora,
        ...c,
      },
      placa: null,
      filialId: null,
      departamentoId: null,
      categoriaNome: null,
      categoriaPrazoDias: null,
      autorId: null,
      autorNome: null,
      ...extra,
    }) as LinhaChamado;

  it('sem prazo gravado usa aberto_em + sla_horas e calcula o atraso', () => {
    const r = paraChamado(linha({}), [], [], agora);
    expect(r).toMatchObject({ etapa: 'novo', prazoDias: 1, atrasado: true, autor: null });
    expect(r.prazoEm.toISOString()).toBe(new Date('2026-11-28T10:00:00-04:00').toISOString());
  });

  it('usa a categoria e o autor cadastrados quando existem', () => {
    const r = paraChamado(
      linha(
        { status: 'aguardando', prazoEm: new Date('2026-12-01T10:00:00-04:00') },
        { categoriaNome: 'Pneu', categoriaPrazoDias: 3, autorId: PESSOAS.joao, autorNome: 'X' },
      ),
      [],
      [],
      agora,
    );
    expect(r).toMatchObject({
      etapa: 'em_tratamento',
      prazoDias: 3,
      atrasado: false,
      categoriaNome: 'Pneu',
      autor: { pessoaId: PESSOAS.joao, nome: 'X' },
    });
  });

  it('histórico em etapas e mapa etapa → status', () => {
    expect(
      paraHistorico({
        em: agora,
        atorNome: null,
        deStatus: 'aberto',
        paraStatus: 'em_andamento',
        responsavel: 'Borracharia',
        texto: 'Em tratamento: Borracharia',
      }),
    ).toMatchObject({ deEtapa: 'novo', paraEtapa: 'em_tratamento' });
    expect(STATUS_DA_ETAPA.em_tratamento).toEqual(['em_andamento', 'aguardando']);
    expect(ehUuid(PESSOAS.joao)).toBe(true);
    expect(ehUuid('Visitante')).toBe(false);
  });
});

describeComBanco('ChamadosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ChamadosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('cria com evidência e protocolo, atualiza, acha por id_mensagem e lista o do seed', async () => {
    const agora = new Date();
    const idMensagem = `teste-${sufixo()}`;
    const [pneu] = (await repo.categorias()).filter((c) => c.nome === 'Pneu');
    const novo = await repo.criar(
      {
        id: randomUUID(),
        veiculoId: VEICULOS.polo,
        abertoPor: PESSOAS.thiago,
        canal: 'whatsapp',
        categoria: 'pneus',
        categoriaId: pneu!.id,
        prioridade: 'media',
        slaHoras: 72,
        prazoEm: new Date(agora.getTime() + 3 * 86_400_000),
        descricao: 'teste',
        idMensagem,
        atendimentoId: null,
        enviadoPor: 'servico',
        evidencias: [
          {
            tipo: 'foto',
            nome: 'foto',
            chave: 'chamados/x/y.jpg',
            sha256: 'a'.repeat(64),
            mimetype: 'image/jpeg',
            tamanhoBytes: 1,
          },
        ],
        abertura: {
          atorId: 'servico',
          atorNome: null,
          deStatus: null,
          paraStatus: 'aberto',
          responsavel: null,
          texto: 'Aberto por WhatsApp com 1 evidência',
        },
      },
      agora,
    );
    expect(novo).toMatchObject({ canal: 'whatsapp', temFoto: true, etapa: 'novo', prazoDias: 3 });
    expect(novo.protocolo).toMatch(/^OS-\d{8}-\d{4}$/);
    expect(novo.evidencias).toHaveLength(1);
    expect(novo.historico).toHaveLength(1);
    expect((await repo.porIdMensagem(idMensagem, agora))?.id).toBe(novo.id);
    const { chamado } = await repo.atualizar(
      novo.id,
      { status: 'em_andamento', responsavel: 'Borracharia', emTratamentoEm: agora },
      {
        atorId: 'teste',
        atorNome: null,
        deStatus: 'aberto',
        paraStatus: 'em_andamento',
        responsavel: 'Borracharia',
        texto: 'Em tratamento: Borracharia',
      },
      agora,
    );
    expect(chamado).toMatchObject({ etapa: 'em_tratamento', responsavel: 'Borracharia' });
    expect(await repo.evidencia(novo.id, novo.evidencias[0]!.id)).toMatchObject({
      chave: 'chamados/x/y.jpg',
    });
    const doJoao = await repo.listar(
      filtrosChamadosSchema.parse({ abertoPor: PESSOAS.joao, atrasado: 'true' }),
      { area: SEM_RESTRICAO },
      agora,
    );
    expect(doJoao.length).toBeGreaterThan(0);

    // C4: área do veículo; fora dela só o autor vê
    expect(novo.filialId).not.toBeNull();
    const ids = async (area: Parameters<typeof repo.listar>[1]) =>
      (await repo.listar(filtrosChamadosSchema.parse({ limite: 500 }), area, agora)).map(
        (c) => c.id,
      );
    const naFilial = { ...SEM_RESTRICAO, filialIds: [novo.filialId!] };
    const outraFilial = { ...SEM_RESTRICAO, filialIds: [randomUUID()] };
    expect(await ids({ area: naFilial })).toContain(novo.id);
    expect(await ids({ area: outraFilial })).not.toContain(novo.id);
    expect(await ids({ area: outraFilial, autorId: PESSOAS.thiago })).toContain(novo.id);
    expect(await ids({ area: { ...SEM_RESTRICAO, vazio: true } })).toEqual([]);
    expect(await repo.contatoDoAutor('Visitante')).toBeNull();
  });
});
