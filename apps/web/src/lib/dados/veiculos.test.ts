import { describe, expect, it } from 'vitest';
import { listarFiliais, listarVeiculos, obterFicha360 } from './veiculos';

describe('veiculos (mock)', () => {
  it('130 veículos em 20 filiais, mix de contratos do seed', async () => {
    const vs = await listarVeiculos();
    expect(vs).toHaveLength(130);
    const filiais = await listarFiliais();
    expect(filiais).toHaveLength(20);
    expect(filiais.find((f) => f.cidade === 'Sinop')?.veiculos).toBe(14);
    const conta = (t: string) => vs.filter((v) => v.contrato === t).length;
    expect({
      localiza: conta('localiza'),
      transamerica: conta('transamerica'),
      proprioOuAmericas: conta('proprio') + conta('locacao_americas'),
    }).toEqual({ localiza: 58, transamerica: 26, proprioOuAmericas: 46 });
    expect(conta('locacao_americas')).toBeGreaterThan(20);
    expect(vs.find((v) => v.placa === 'QCT7H44')?.contrato).toBe('proprio');
    expect(vs.every((v) => v.simulado)).toBe(true);
    expect(new Set(vs.map((v) => v.placa)).size).toBe(130);
  });

  it('empresa do grupo e uso coletivo (sem condutor fixo)', async () => {
    const vs = await listarVeiculos();
    expect(new Set(vs.map((v) => v.empresaNome))).toEqual(
      new Set(['Amazônia Máquinas', 'Araguaia', 'Tratormáq']),
    );
    expect(vs.find((v) => v.placa === 'QBX4F21')?.empresa).toBe('amazonia');
    const coletivos = await listarVeiculos({ uso: 'coletivo' });
    expect(coletivos.length).toBeGreaterThan(0);
    expect(coletivos.every((v) => v.condutor === null)).toBe(true);
    const tratormaq = await listarVeiculos({ empresa: 'tratormaq' });
    expect(tratormaq.length).toBeGreaterThan(0);
    expect(tratormaq.every((v) => v.empresa === 'tratormaq')).toBe(true);
    expect((await listarFiliais()).find((f) => f.cidade === 'Cuiabá')?.empresa).toBe('araguaia');
  });

  it('filtra por filial, situação, contrato, departamento e busca', async () => {
    const sinop = (await listarFiliais()).find((f) => f.cidade === 'Sinop')!;
    expect(await listarVeiculos({ filialId: sinop.id })).toHaveLength(14);
    const bloqueados = await listarVeiculos({ situacao: 'bloqueado' });
    expect(bloqueados.map((v) => v.placa).sort()).toEqual(['QBX4F21', 'QCT7H44', 'RAC2J09']);
    expect((await listarVeiculos({ busca: 'qbx-4f21' }))[0]?.placa).toBe('QBX4F21');
    expect((await listarVeiculos({ busca: 'joão pereira' }))[0]?.placa).toBe('QBX4F21');
    expect(
      (await listarVeiculos({ contrato: 'proprio' })).every((v) => v.contrato === 'proprio'),
    ).toBe(true);
    expect(
      (await listarVeiculos({ departamento: 'pecas' })).every((v) => v.departamento === 'pecas'),
    ).toBe(true);
  });

  it('ficha 360 do veículo da demo, com CNH mascarada por padrão (R1)', async () => {
    const f = await obterFicha360('qbx-4f21');
    expect(f).not.toBeNull();
    expect(f!.condutor).toBe('João Pereira');
    expect(f!.condutorDocumento?.cnh).toBe('*******4821');
    expect(f!.condutorDocumento?.cpf).toMatch(/^\*\*\*\.\d{3}\.\d{3}-\*\*$/);
    expect(f!.periodos).toHaveLength(4);
    expect(f!.eventos.length).toBeGreaterThan(10);
    expect(f!.indicadores.gasto12m.valor).toBe(f!.manutencoes.reduce((s, m) => s + m.valor, 0));
    expect(f!.regras.map((r) => r.id)).toContain('pneu');
    expect(f!.sugestaoDano).not.toBeNull();
  });

  it('com dados_pessoais:ler mostra CPF/CNH completos', async () => {
    const f = await obterFicha360('QBX4F21', { verDadosPessoais: true });
    expect(f!.condutorDocumento?.cnh).toBe('73019264821');
    expect(f!.condutorDocumento?.cpf).toMatch(/^\d{11}$/);
  });

  it('outro veículo tem ficha genérica; inexistente é null', async () => {
    const [proprio] = await listarVeiculos({ contrato: 'proprio' });
    const f = await obterFicha360(proprio!.id);
    expect(f!.regras).toEqual([]);
    expect(f!.eventos).toHaveLength(1);
    expect(f!.indicadores.pneus).toBeNull();
    const locado = (await listarVeiculos({ contrato: 'localiza' })).find(
      (v) => v.placa !== 'QBX4F21',
    )!;
    const fl = await obterFicha360(locado.id);
    expect(fl!.regras.length).toBeGreaterThan(0);
    expect(fl!.indicadores.pneus?.total).toBeGreaterThan(0);
    expect(fl!.indicadores.proximaRevisao.faltam).toBeGreaterThan(0);
    expect(await obterFicha360('XXX0000')).toBeNull();
  });
});
