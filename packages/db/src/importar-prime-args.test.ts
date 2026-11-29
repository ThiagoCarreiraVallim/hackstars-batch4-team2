import { describe, expect, it } from 'vitest';
import {
  USO_IMPORTAR_PRIME,
  lerArgumentosImportarPrime,
  resumoEmTexto,
} from './importar-prime-args';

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
      veiculos: { criados: 66, atualizados: 0, soNoHistorico: 3, deOutraEmpresa: 1 },
      condutores: { criados: 41, atualizados: 0, soNoHistorico: 2, deOutraEmpresa: 0 },
      postos: 100,
      precos: { novos: 300, jaGravados: 0 },
      abastecimentos: { criados: 1900, atualizados: 2, semCondutor: 5 },
      linhasTotal: 2107,
      linhasErro: 1,
      avisos: 7,
    });
    expect(texto).toContain('veículos: 66 novos, 0 atualizados, 3 só no histórico');
    expect(texto).toContain('abastecimentos: 1900 novos, 2 atualizados, 5 sem condutor');
    expect(texto).toContain('2107 lidas, 1 com erro');
  });
});
