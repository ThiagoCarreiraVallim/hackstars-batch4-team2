import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarSubunidade, listarSubunidades, reiniciarConfiguracoes } from './configuracoes';

describe('subunidades', () => {
  beforeEach(() => reiniciarConfiguracoes());

  it('semente: 20 filiais, 4 departamentos e centros de custo, com veículos contados', async () => {
    expect(await listarSubunidades('filial')).toHaveLength(20);
    const empresas = await listarSubunidades('empresa');
    expect(empresas.map((e) => e.nome)).toEqual(['Amazônia Máquinas', 'Araguaia', 'Tratormáq']);
    expect(empresas.reduce((s, e) => s + (e.veiculos ?? 0), 0)).toBe(130);
    expect((await listarSubunidades('centro_custo')).map((c) => c.nome)).toContain(
      'Negócios Digitais',
    );
    const deps = await listarSubunidades('departamento');
    expect(deps).toHaveLength(4);
    expect(deps.reduce((s, d) => s + (d.veiculos ?? 0), 0)).toBe(130);
    expect((await listarSubunidades('centro_custo')).length).toBeGreaterThan(0);
  });

  it('cadastra centro de custo e recusa código repetido ou inválido', async () => {
    const r = await cadastrarSubunidade({ tipo: 'centro_custo', codigo: 'cc-5010', nome: 'TI' });
    expect(r.ok && r.subunidade).toMatchObject({ codigo: 'CC-5010', veiculos: 0 });
    expect(
      await cadastrarSubunidade({ tipo: 'centro_custo', codigo: 'CC-5010', nome: 'Outro' }),
    ).toEqual({ ok: false, erros: { codigo: 'Já existe uma subunidade com este código.' } });
    const ruim = await cadastrarSubunidade({ tipo: 'loja', codigo: '!', nome: '' });
    expect(ruim.ok || Object.keys(ruim.erros).sort()).toEqual(['codigo', 'nome', 'tipo']);
  });
});
