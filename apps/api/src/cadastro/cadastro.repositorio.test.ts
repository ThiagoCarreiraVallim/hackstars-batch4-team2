// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { auditLog, documentos, filiais } from '@frota/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { ACOES_REGISTRO, CadastroRepositorioDrizzle } from './cadastro.repositorio';

describe('ACOES_REGISTRO', () => {
  it('inclui cadastro, correção, acesso e CRLV', () => {
    expect(ACOES_REGISTRO).toContain('cadastro.corrigido');
    expect(ACOES_REGISTRO).toContain('acesso.senha_resetada');
  });
});

const celular = () => `+55659${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

describeComBanco('CadastroRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new CadastroRepositorioDrizzle(conexao.db);
  const agora = new Date();
  afterAll(() => conexao.sql.end());

  it('cria pessoa com 2 celulares, corrige a lista e acha o dono', async () => {
    const [filial] = await conexao.db.select({ id: filiais.id }).from(filiais).limit(1);
    const [a, b, c] = [celular(), celular(), celular()];
    const nome = `Pessoa Teste ${sufixo()}`;
    const id = await repo.criarPessoa(
      {
        nome,
        cargo: 'Técnico',
        papel: 'condutor',
        filialId: filial!.id,
        setorId: null,
        telefones: [a, b],
        cnhValidade: new Date('2020-01-31T00:00:00Z'),
        cotaLitrosMes: 120,
        veiculoId: null,
      },
      agora,
    );
    expect(await repo.pessoa(id)).toMatchObject({ nome, telefones: [a, b], logtoId: null });
    expect(await repo.donosDosTelefones([b])).toEqual([{ telefone: b, pessoaId: id, nome }]);
    expect(await repo.donosDosTelefones([b], id)).toEqual([]);

    await repo.corrigirPessoa(id, { telefones: [c, a], cargo: 'Mecânico' }, agora);
    expect(await repo.pessoa(id)).toMatchObject({ cargo: 'Mecânico', telefones: [c, a] });
    await repo.corrigirPessoa(id, { telefones: [] }, agora);
    expect((await repo.pessoa(id))!.telefones).toEqual([]);

    const sem = await repo.listarPessoas(
      { busca: nome, pendencia: 'sem_celular', limite: 25, offset: 0 },
      agora,
    );
    expect(sem.itens.map((p) => p.id)).toEqual([id]);
    const vencida = await repo.listarPessoas(
      { busca: nome, pendencia: 'cnh_vencida', limite: 25, offset: 0 },
      agora,
    );
    expect(vencida.total).toBe(1);
    const pend = await repo.contarPendencias([filial!.id], agora);
    expect(pend.comPendencia).toBeGreaterThanOrEqual(1);
    const resumo = await repo.resumo(undefined, agora);
    expect(resumo.total).toBeGreaterThanOrEqual(resumo.ativos);
  });

  it('cria e corrige veículo com contrato, CRLV e cota', async () => {
    const [filial] = await conexao.db.select({ id: filiais.id }).from(filiais).limit(1);
    const placa = `TS${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${Math.floor(
      Math.random() * 10,
    )}A${String(Math.floor(Math.random() * 100)).padStart(2, '0')}`;
    const id = await repo.criarVeiculo(
      {
        placa,
        marca: 'Fiat',
        modelo: 'Mobi',
        tipo: 'carro',
        combustivel: 'flex',
        capacidadeTanqueL: 47,
        filialId: filial!.id,
        setorId: null,
        contrato: 'proprio',
        kmAtual: 10,
        crlvDisponivel: true,
        crlvValidade: new Date('2027-12-31T00:00:00Z'),
        condutorId: null,
        cotaLitrosMes: 200,
      },
      agora,
    );
    expect(await repo.veiculo(id)).toMatchObject({
      placa,
      contrato: 'proprio',
      cotaLitrosMes: 200,
      crlvDisponivel: true,
      crlvValidade: new Date('2027-12-31T00:00:00Z'),
    });
    expect(await repo.veiculoComPlaca([placa])).toBe(id);
    expect(await repo.veiculoComPlaca([placa], id)).toBeNull();
    await repo.corrigirVeiculo(
      id,
      { contrato: 'localiza', kmAtual: 99 },
      new Date(Date.now() + 1000),
    );
    expect(await repo.veiculo(id)).toMatchObject({ contrato: 'localiza', kmAtual: 99 });
    // a validade mora no documento `crlv`: corrigir atualiza o mesmo documento
    await repo.corrigirVeiculo(
      id,
      { crlvValidade: new Date('2028-06-30T00:00:00Z') },
      new Date(Date.now() + 2000),
    );
    expect((await repo.veiculo(id))?.crlvValidade).toEqual(new Date('2028-06-30T00:00:00Z'));
    const docs = await conexao.db
      .select({ vencimento: documentos.vencimento })
      .from(documentos)
      .where(and(eq(documentos.veiculoId, id), eq(documentos.tipo, 'crlv')));
    expect(docs).toEqual([{ vencimento: new Date('2028-06-30T00:00:00Z') }]);
    const lista = await repo.listarVeiculos({ busca: placa, limite: 25, offset: 0 });
    expect(lista.itens.map((v) => v.id)).toEqual([id]);

    await conexao.db.insert(auditLog).values({
      atorId: 'teste',
      acao: 'veiculo.cadastrado',
      entidade: 'veiculo',
      entidadeId: id,
      origem: 'api',
    });
    const [ultimo] = await repo.registro(1);
    expect(ultimo).toMatchObject({ acao: 'veiculo.cadastrado', placa, ator: null });
  });
});
