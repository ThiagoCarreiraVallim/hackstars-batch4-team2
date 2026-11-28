import { beforeEach, describe, expect, it } from 'vitest';
import {
  cadastrarSubunidade,
  listarSubunidades,
  obterRegrasAbastecimento,
  reiniciarConfiguracoes,
  salvarRegrasAbastecimento,
} from './configuracoes';

const form = {
  janelaInicio: '05:00',
  janelaFim: '21:00',
  intervalo: '120',
  maximoDia: '3',
  etanolMin: '6',
  etanolMax: '12',
  gasolinaMin: '9',
  gasolinaMax: '13',
  dieselMin: '5',
  dieselMax: '13',
  'tanque:Strada': '58',
};

describe('regras de abastecimento (F14)', () => {
  beforeEach(() => reiniciarConfiguracoes());

  it('valores iniciais do cliente', async () => {
    const r = await obterRegrasAbastecimento();
    expect(r.janela).toEqual({ inicio: '05:00', fim: '21:00', fuso: 'America/Cuiaba' });
    expect(r.intervaloMinimoMin).toBe(120);
    expect(r.maximoPorDia).toBe(3);
    expect(r.faixasKmPorLitro).toEqual({
      etanol: { min: 6, max: 12 },
      gasolina: { min: 9, max: 13 },
      diesel: { min: 5, max: 13 },
    });
    expect(Object.fromEntries(r.tanques.map((t) => [t.modelo, t.litros]))).toEqual({
      Strada: 58,
      Oroch: 45,
      Uno: 48,
      Polo: 52,
    });
  });

  it('grava alteração válida com autor', async () => {
    const r = await salvarRegrasAbastecimento(
      { ...form, intervalo: '90', 'tanque:Oroch': '46' },
      'Carla',
    );
    expect(r.ok).toBe(true);
    const atual = await obterRegrasAbastecimento();
    expect(atual.intervaloMinimoMin).toBe(90);
    expect(atual.tanques.find((t) => t.modelo === 'Oroch')?.litros).toBe(46);
    expect(atual.atualizadoPor).toBe('Carla');
  });

  it('recusa faixa invertida, janela invertida e tanque absurdo sem gravar', async () => {
    const r = await salvarRegrasAbastecimento(
      {
        ...form,
        etanolMin: '12',
        etanolMax: '6',
        janelaInicio: '22:00',
        maximoDia: '0',
        'tanque:Uno': '5',
      },
      'Carla',
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erros).sort()).toEqual(['etanol', 'janela', 'maximoDia', 'tanque:Uno']);
    expect((await obterRegrasAbastecimento()).faixasKmPorLitro.etanol.min).toBe(6);
  });

  it('hora fora do formato', async () => {
    const r = await salvarRegrasAbastecimento({ ...form, janelaFim: '25:00' }, 'Carla');
    expect(r.ok || r.erros.janela).toBe('Use o formato HH:MM.');
  });
});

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
