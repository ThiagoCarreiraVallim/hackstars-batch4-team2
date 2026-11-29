import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { escreverExportSintetico } from './__fixtures__/prime-export';
import { hashDoConjunto, lerPastaPrime } from './importar-prime-pasta';

describe('lerPastaPrime', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'prime-pasta-'));
    await escreverExportSintetico(dir, { meses: 3 });
    await writeFile(path.join(dir, 'json', 'outro.json'), '{}');
    await writeFile(
      path.join(dir, 'json', 'abastecimentos_2030-01-01_2030-01-31.json'),
      '{quebrado',
    );
    await writeFile(path.join(dir, 'Prime 9001 TESTE.xlsx'), 'ignorado');
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it('acha veículos, condutores, abastecimentos por mês e preços da rede', async () => {
    const a = await lerPastaPrime(dir);
    expect(a.veiculos?.nome).toBe('json/veiculo.json');
    expect(a.condutores?.nome).toBe('json/condutor.json');
    expect(a.abastecimentos.map((x) => x.nome)).toEqual([
      'json/abastecimentos_2025-01-01_2025-01-31.json',
      'json/abastecimentos_2025-02-01_2025-02-28.json',
      'json/abastecimentos_2025-03-01_2025-03-31.json',
    ]);
    expect(a.precosRede.map((x) => x.nome)).toEqual([
      'precos_rede/2026-11-28/0515/precos_rede.json',
    ]);
    expect(a.ilegiveis).toEqual([
      { nome: 'json/abastecimentos_2030-01-01_2030-01-31.json', motivo: 'JSON inválido' },
    ]);
    expect(a.veiculos?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(Array.isArray(a.veiculos?.json)).toBe(true);
  });

  it('hash do conjunto é estável e muda com o conteúdo', async () => {
    const a = await lerPastaPrime(dir);
    const b = await lerPastaPrime(dir);
    expect(hashDoConjunto(a)).toBe(hashDoConjunto(b));
    await writeFile(path.join(dir, 'json', 'condutor.json'), '[]');
    expect(hashDoConjunto(await lerPastaPrime(dir))).not.toBe(hashDoConjunto(a));
  });

  it('pasta sem json/ nem precos_rede/ devolve vazio; pasta inexistente lança', async () => {
    const vazia = await mkdtemp(path.join(tmpdir(), 'prime-vazia-'));
    try {
      expect(await lerPastaPrime(vazia)).toEqual({
        veiculos: null,
        condutores: null,
        abastecimentos: [],
        precosRede: [],
        ilegiveis: [],
      });
    } finally {
      await rm(vazia, { recursive: true, force: true });
    }
    await expect(lerPastaPrime(path.join(dir, 'nao-existe'))).rejects.toThrow(/não encontrada/);
  });
});
