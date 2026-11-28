import { validarCpf } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { gerarSeed } from './seed';
import { CENARIO_IDS, PLACAS_CENARIO } from './seed-cenario';

describe('cenário da demo do agente', () => {
  const dados = gerarSeed();
  const polo = dados.veiculos.find((v) => v.placa === 'RQP3E45');

  it('inclui o Polo de 52 L com a transação de 60 L recusada em 28/11 às 08:12', () => {
    expect(polo).toMatchObject({ modelo: 'Polo', capacidadeTanqueL: 52, simulado: true });
    const recusada = dados.abastecimentos.find(
      (a) => a.veiculoId === polo?.id && a.status === 'recusado',
    );
    expect(recusada).toMatchObject({
      litros: 60,
      codigoBloqueio: 'capacidade_tanque',
      mensagemPrime: 'CAPACIDADE DE TANQUE EXCEDIDA',
    });
    expect(recusada?.ocorridoEm?.toISOString()).toBe('2026-11-28T12:12:00.000Z');
  });

  it('tanques do cliente: Strada 58, Oroch 45, Uno 48, Polo 52', () => {
    const tanque = (modelo: string) =>
      dados.tanquesModelo.find((t) => t.modelo === modelo)?.capacidadeL;
    expect([tanque('Strada'), tanque('Oroch'), tanque('Uno'), tanque('Polo')]).toEqual([
      58, 45, 48, 52,
    ]);
  });

  it('pessoas com telefone e papel; CPFs válidos', () => {
    const ids = Object.values(CENARIO_IDS.pessoas);
    const pessoas = dados.condutores.filter((c) => ids.includes(c.id as never));
    expect(pessoas).toHaveLength(6);
    expect(pessoas.every((p) => p.telefone?.startsWith('5566999990'))).toBe(true);
    expect(pessoas.map((p) => p.papel)).toContain('gestao_frota');
    expect(pessoas.every((p) => validarCpf(p.cpf))).toBe(true);
  });

  it('os 7 veículos do cenário existem, com cartão Prime', () => {
    const doCenario = dados.veiculos.filter((v) =>
      (PLACAS_CENARIO as readonly string[]).includes(v.placa),
    );
    expect(doCenario).toHaveLength(7);
    expect(doCenario.every((v) => v.cartaoFinal?.length === 4)).toBe(true);
    expect(doCenario.find((v) => v.placa === 'SBR2C34')?.cartaoStatus).toBe('bloqueado');
  });
});
