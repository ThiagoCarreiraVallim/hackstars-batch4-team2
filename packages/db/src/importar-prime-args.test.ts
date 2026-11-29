import { DrizzleQueryError } from 'drizzle-orm/errors';
import { describe, expect, it } from 'vitest';
import {
  USO_IMPORTAR_PRIME,
  lerArgumentosImportarPrime,
  limposEmTexto,
  mensagemDeFalha,
  resumoEmTexto,
} from './importar-prime-args';
import { ErroCargaPrime } from './importar-prime-gravar';

const GRUPOS = ['amazonia', 'araguaia', 'tratormaq'] as const;

describe('argumentos do importar:prime', () => {
  it('aceita --x valor, --x=valor, -- do pnpm e --validar', () => {
    expect(
      lerArgumentosImportarPrime(
        ['--', '--dir', './dados', '--empresa=9001', '--grupo', 'araguaia'],
        GRUPOS,
      ),
    ).toEqual({ dir: './dados', empresa: 9001, grupo: 'araguaia', validar: false });
    expect(lerArgumentosImportarPrime(['--dir=x', '--empresa', '7', '--validar'], GRUPOS)).toEqual({
      dir: 'x',
      empresa: 7,
      validar: true,
    });
  });

  it('recusa o que falta ou não existe', () => {
    expect(lerArgumentosImportarPrime([], GRUPOS)).toEqual({ erro: USO_IMPORTAR_PRIME });
    expect(lerArgumentosImportarPrime(['--dir'], GRUPOS)).toHaveProperty(
      'erro',
      expect.stringMatching(/Falta o valor de --dir/),
    );
    expect(lerArgumentosImportarPrime(['--sem-anonimizar'], GRUPOS)).toHaveProperty(
      'erro',
      expect.stringMatching(/desconhecido/),
    );
    expect(lerArgumentosImportarPrime(['--dir', 'x', '--empresa', 'abc'], GRUPOS)).toHaveProperty(
      'erro',
      expect.stringMatching(/numérico/),
    );
    expect(
      lerArgumentosImportarPrime(['--dir', 'x', '--empresa', '1', '--grupo', 'outra'], GRUPOS),
    ).toHaveProperty('erro', expect.stringMatching(/--grupo deve ser/));
  });

  it('resumo só com contagens', () => {
    const texto = resumoEmTexto({
      empresa: 'tratormaq',
      importacaoId: 'id-1',
      filiais: 4,
      subunidades: 10,
      veiculos: {
        criados: 66,
        atualizados: 0,
        soNoHistorico: 3,
        deOutraEmpresa: 1,
        preservados: 2,
      },
      condutores: {
        criados: 41,
        atualizados: 0,
        soNoHistorico: 2,
        deOutraEmpresa: 0,
        preservados: 0,
      },
      postos: 100,
      precos: { novos: 300, jaGravados: 0 },
      abastecimentos: { criados: 1900, atualizados: 2, semCondutor: 5 },
      linhasTotal: 2107,
      linhasErro: 1,
      linhasPuladas: 0,
      duplicadas: 4,
      limpos: { prefixo_veiculo: 2, centroDeCustoVeiculo: 1 },
      avisos: 7,
    });
    expect(texto).toContain('veículos: 66 novos, 0 atualizados, 3 só no histórico');
    expect(texto).toContain('abastecimentos: 1900 novos, 2 atualizados, 5 sem condutor');
    expect(texto).toContain('2107 lidas, 1 com erro');
    expect(texto).toContain('4 repetidas entre arquivos');
    expect(texto).toContain('2 cadastrados fora do Prime');
    expect(texto).toContain('3 campos limpos');
    expect(texto).toContain('  prefixo_veiculo: 2');
    expect(texto).toContain('pseudonimizados');
  });

  it('varredura sem campo limpo', () => {
    expect(limposEmTexto({})).toMatch(/nenhum campo limpo/);
  });
});

describe('mensagem de falha do importar:prime', () => {
  // valores fictícios no formato que um dado real teria
  const SQL = 'insert into "condutores" ("nome", "cpf") values ($1, $2)';
  const PARAMS = ['JOAO TESTE FICTICIO', '12345678909'];

  it('erro do Postgres embrulhado pelo drizzle 0.45: só código e constraint', () => {
    const pg = Object.assign(
      new Error('duplicate key value violates unique constraint "condutores_cpf_unique"'),
      {
        code: '23505',
        constraint_name: 'condutores_cpf_unique',
        detail: 'Key (cpf)=(12345678909) already exists.',
      },
    );
    const e = new DrizzleQueryError(SQL, PARAMS, pg);
    // o formato que vazaria: message = "Failed query: <sql>\nparams: <valores>"
    expect(e.message).toContain('params: JOAO TESTE FICTICIO,12345678909');
    const m = mensagemDeFalha(e);
    expect(m).toBe('Falhou no banco (23505, condutores_cpf_unique); nada foi gravado.');
    for (const proibido of [...PARAMS, 'insert into', 'Failed query', 'Key (cpf)']) {
      expect(m).not.toContain(proibido);
    }
  });

  it('erro do driver direto, sem constraint, e campos que não parecem código', () => {
    expect(mensagemDeFalha(Object.assign(new Error('x'), { code: '22003' }))).toBe(
      'Falhou no banco (22003); nada foi gravado.',
    );
    const estranho = mensagemDeFalha(
      new DrizzleQueryError(SQL, PARAMS, Object.assign(new Error('y'), { code: 'JOAO TESTE' })),
    );
    expect(estranho).not.toContain('JOAO');
    expect(estranho).toMatch(/^Falhou \(Error\); nada foi gravado/);
  });

  it('erro nosso sai com a mensagem; qualquer outro, sem detalhe', () => {
    expect(mensagemDeFalha(new ErroCargaPrime('use --grupo'))).toBe('Falhou: use --grupo');
    const m = mensagemDeFalha(new TypeError('Cannot read 12345678909'));
    expect(m).toBe(
      'Falhou (TypeError); nada foi gravado. Detalhe omitido: pode citar dado do arquivo.',
    );
    expect(mensagemDeFalha('texto solto')).toMatch(/erro desconhecido/);
    expect(mensagemDeFalha(null)).toMatch(/erro desconhecido/);
  });
});
