// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { criarAnonimizador, importarBasePessoas, type Aba } from '@frota/integrations';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { CIDADE_NAO_INFORMADA, PessoasRepositorioDrizzle } from './pessoas.repositorio';

const CHAVE = 'chave-de-teste-com-32-caracteres-ok!';

describeComBanco('PessoasRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new PessoasRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('grava a base pseudonimizada, casa com o condutor do Prime e não grava dado de entrada', async () => {
    const s = sufixo().toUpperCase();
    const agora = new Date();
    const [empresa] = await conexao.sql`select id, codigo from empresas order by codigo limit 1`;
    expect(await repo.codigoEmpresa(empresa!.id)).toBe(empresa!.codigo);
    expect(await repo.codigoEmpresa('00000000-0000-4000-8000-000000000999')).toBeNull();

    // filial existente com o mesmo código de unidade (grafia diferente)
    const [filial] = await conexao.sql`
      insert into filiais (empresa_id, nome, cidade, unidade_prime)
      values (${empresa!.id}, ${`T${s}01 - SERVICOS`}, 'Cidade Simulada', ${`T${s}01 - SERVICOS`})
      returning id`;
    const a = criarAnonimizador(CHAVE);
    const cpf = `${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}00`;
    const chavePrime = a.identificador('pessoa', `cpf:${cpf}`);
    const [prime] = await conexao.sql`
      insert into condutores (nome, cnh, filial_id, chave_anonima, origem_dado, empresa_id)
      values ('Nome Ficticio Prime', '12345678901', ${filial!.id}, ${chavePrime}, 'prime_anonimizado', ${empresa!.id})
      returning id`;

    const entradas = {
      nome1: `Pessoa Entrada ${s}`,
      nome2: `Outra Entrada ${s}`,
      celular: `(66) 9${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`,
      cnh: `9${String(Math.floor(Math.random() * 1e10)).padStart(10, '0')}`,
    };
    const abas: Aba[] = [
      {
        nome: 'Base',
        linhas: [
          ['NOME', 'UNIDADE', 'SETOR', 'CARGO', 'CPF', 'CELULAR', 'CNH', 'SITUAÇÃO'],
          [
            entradas.nome1,
            `T${s}01  servicos`,
            'Diretoria',
            'Gerente',
            cpf,
            entradas.celular,
            entradas.cnh,
            'Ativo',
          ],
          [entradas.nome2, `T${s}02 - PECAS`, 'Peças', 'Vendedor', null, null, null, 'Inativo'],
        ],
      },
    ];
    const lido = importarBasePessoas(abas, { anonimizador: a, empresa: empresa!.codigo });
    expect(lido.erros).toEqual([]);
    const r = await repo.aplicarBasePessoas(lido.validos, empresa!.id, agora);
    expect(r).toMatchObject({ criados: 1, atualizados: 1 });

    const [casado] = await conexao.sql`
      select c.id, c.nome, c.cargo, c.ativo, c.telefone, c.filial_id, d.codigo as depto
      from condutores c left join departamentos d on d.id = c.departamento_id
      where c.chave_anonima = ${chavePrime}`;
    expect(casado).toMatchObject({
      id: prime!.id,
      nome: 'Nome Ficticio Prime',
      cargo: 'Gerente',
      ativo: true,
      filial_id: filial!.id,
      depto: 'administrativo',
    });
    expect(casado!.telefone).toMatch(/^999/);
    const [tel] = await conexao.sql`
      select telefone, principal from telefones_pessoa where condutor_id = ${prime!.id}`;
    expect(tel).toMatchObject({ telefone: `+${casado!.telefone}`, principal: true });

    const [novo] = await conexao.sql`
      select c.*, f.cidade as filial_cidade, f.unidade_prime
      from condutores c join filiais f on f.id = c.filial_id
      where c.chave_anonima = ${lido.validos[1]!.chaveAnonima}`;
    expect(novo).toMatchObject({
      ativo: false,
      cpf: null,
      filial_cidade: CIDADE_NAO_INFORMADA,
      unidade_prime: `T${s}02 - PECAS`,
    });
    const gravado = JSON.stringify(
      await conexao.sql`
        select c.*, t.telefone as tel from condutores c
        left join telefones_pessoa t on t.condutor_id = c.id
        where c.id in (${prime!.id}, ${novo!.id})`,
    );
    for (const v of [
      entradas.nome1,
      entradas.nome2,
      cpf,
      entradas.cnh,
      entradas.celular.replace(/\D/g, ''),
    ]) {
      expect(gravado).not.toContain(v);
    }
    expect(JSON.stringify(r)).not.toContain(entradas.nome1);

    // reaplicar atualiza; quem sumiu da base não é inativado
    const r2 = await repo.aplicarBasePessoas([lido.validos[0]!], empresa!.id, agora);
    expect(r2.atualizados).toBe(1);
    expect(r2.avisos.join(' ')).toMatch(/não estão na base; não foram inativadas/);
    const [continua] = await conexao.sql`select ativo from condutores where id = ${novo!.id}`;
    expect(continua!.ativo).toBe(false);
  });
});
