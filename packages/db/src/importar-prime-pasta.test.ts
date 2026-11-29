import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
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

  it('não entra em subpastas de json/ e, com dois cadastros, usa o mais recente', async () => {
    const d = await mkdtemp(path.join(tmpdir(), 'prime-dup-'));
    try {
      await escreverExportSintetico(d, { meses: 1 });
      const copia = path.join(d, 'json', 'copia-antiga');
      await mkdir(copia);
      await writeFile(path.join(copia, 'abastecimentos_2025-01-01_2025-01-31.json'), '[]');
      // veiculos.json (mais novo) vence veiculo.json, mesmo vindo depois na ordem alfabética
      await writeFile(path.join(d, 'json', 'veiculos.json'), '[{"cod_veiculo":1}]');
      const antigo = new Date('2020-01-01T00:00:00Z');
      await utimes(path.join(d, 'json', 'veiculo.json'), antigo, antigo);
      const a = await lerPastaPrime(d);
      expect(a.abastecimentos.map((x) => x.nome)).toEqual([
        'json/abastecimentos_2025-01-01_2025-01-31.json',
      ]);
      expect(a.veiculos?.nome).toBe('json/veiculos.json');
      expect(a.veiculos?.modificadoEm).toBeInstanceOf(Date);
      expect(a.ignorados).toEqual([
        { nome: 'json/copia-antiga', motivo: 'subpasta de json/ não é lida' },
        { nome: 'json/veiculo.json', motivo: 'cadastro mais antigo que json/veiculos.json' },
      ]);
    } finally {
      await rm(d, { recursive: true, force: true });
    }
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
        ignorados: [],
      });
    } finally {
      await rm(vazia, { recursive: true, force: true });
    }
    await expect(lerPastaPrime(path.join(dir, 'nao-existe'))).rejects.toThrow(/não encontrada/);
  });
});
