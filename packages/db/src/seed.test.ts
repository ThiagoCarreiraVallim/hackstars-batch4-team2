import { placaValida, validarCpf } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { FILIAIS_SEED, gerarSeed } from './seed';
import { PLACAS_CENARIO } from './seed-cenario';

describe('seed simulado', () => {
  const dados = gerarSeed();

  it('gera 20 filiais em MT incluindo as 8 cidades reais', () => {
    expect(dados.filiais).toHaveLength(20);
    const cidades = dados.filiais.map((f) => f.cidade);
    for (const cidade of [
      'Sinop',
      'Sorriso',
      'Lucas do Rio Verde',
      'Nova Mutum',
      'Tapurah',
      'Alta Floresta',
      'Matupá',
      'Porto dos Gaúchos',
    ]) {
      expect(cidades).toContain(cidade);
    }
    expect(new Set(cidades).size).toBe(20);
    expect(dados.filiais.every((f) => f.uf === 'MT')).toBe(true);
  });

  it('gera 130 veículos com o mix próprio/Localiza/Transamérica (+ 7 do cenário)', () => {
    const cenario = new Set<string>(PLACAS_CENARIO);
    const gerados = dados.veiculos.filter((v) => !cenario.has(v.placa));
    expect(gerados).toHaveLength(130);
    expect(dados.veiculos).toHaveLength(137);
    const geradosIds = new Set(gerados.map((v) => v.id));
    expect(FILIAIS_SEED.reduce((s, f) => s + f.veiculos, 0)).toBe(130);
    const contar = (tipo: string) =>
      dados.contratos.filter((c) => c.tipo === tipo && geradosIds.has(c.veiculoId)).length;
    expect(contar('localiza')).toBe(58);
    expect(contar('transamerica')).toBe(26);
    expect(contar('proprio')).toBe(46);
  });

  it('placas válidas e únicas; CPFs válidos e únicos', () => {
    const placas = dados.veiculos.map((v) => v.placa);
    expect(placas.every(placaValida)).toBe(true);
    expect(new Set(placas).size).toBe(placas.length);
    const cpfs = dados.condutores.map((c) => c.cpf);
    expect(cpfs.every((cpf) => validarCpf(cpf ?? ''))).toBe(true);
    expect(new Set(cpfs).size).toBe(cpfs.length);
    const telefones = dados.condutores.map((c) => c.telefone);
    expect(telefones.every((t) => /^55\d{11}$/.test(t ?? ''))).toBe(true);
    expect(new Set(telefones).size).toBe(telefones.length);
  });

  it('referências consistentes e tudo marcado como simulado', () => {
    const filialIds = new Set(dados.filiais.map((f) => f.id));
    const condutorIds = new Set(dados.condutores.map((c) => c.id));
    for (const v of dados.veiculos) {
      expect(filialIds.has(v.filialId)).toBe(true);
      if (v.condutorId) expect(condutorIds.has(v.condutorId)).toBe(true);
    }
    expect(
      [
        ...dados.filiais,
        ...dados.condutores,
        ...dados.veiculos,
        ...dados.contratos,
        ...dados.tanquesModelo,
        ...dados.regrasAbastecimento,
        ...dados.checklistModelos,
        ...dados.checklists,
        ...dados.abastecimentos,
        ...dados.chamados,
        ...dados.multas,
      ].every((r) => r.simulado),
    ).toBe(true);
  });

  it('empresas, áreas e orçamento simulados (estrutura das planilhas, sem dado real)', () => {
    expect(dados.empresas.map((e) => e.codigo)).toEqual(['amazonia', 'araguaia', 'tratormaq']);
    expect(dados.subunidades.every((s) => s.tipo === 'centro_custo')).toBe(true);
    expect(dados.veiculos.every((v) => v.empresaId && v.uso && v.tipo)).toBe(true);
    expect(dados.veiculos.filter((v) => !v.condutorId).every((v) => v.uso === 'coletivo')).toBe(
      true,
    );
    expect(dados.orcamentos).toHaveLength(72);
    const chaves = dados.orcamentos.map((o) =>
      [o.centroCustoId, o.categoria, o.origem, o.competencia?.toISOString()].join('|'),
    );
    expect(new Set(chaves).size).toBe(chaves.length);
    expect(dados.orcamentos.every((o) => o.simulado)).toBe(true);
  });

  it('é determinístico', () => {
    expect(gerarSeed()).toEqual(dados);
    expect(gerarSeed(1).veiculos[0]?.placa).not.toBe(dados.veiculos[0]?.placa);
  });
});
