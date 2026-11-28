import { beforeEach, describe, expect, it } from 'vitest';
import { criarOrdemServico, listarOrdensServico, reiniciarOrdensServico } from './ordens-servico';

const valida = {
  placa: 'qbx-4f21',
  tipo: 'pneus',
  descricao: 'Troca do pneu traseiro direito',
  prestador: 'Borracharia credenciada Sinop',
  custo: '480.50',
  km: '84.371',
  data: '2026-11-28',
  chamado: '#318',
};

describe('ordens de serviço (cadastro manual)', () => {
  beforeEach(() => reiniciarOrdensServico());

  it('lista a semente, mais recente primeiro, e filtra por placa', async () => {
    const os = await listarOrdensServico();
    expect(os.map((o) => o.numero)).toEqual([1043, 1042]);
    expect(os[0]!.chamadoNumero).toBe(312);
    expect(await listarOrdensServico({ placa: 'RAA8B13' })).toEqual([]);
  });

  it('cria OS válida com número seguinte, placa normalizada e km sem pontos', async () => {
    const r = await criarOrdemServico(valida, 'Ana Ribeiro');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.os).toMatchObject({
      numero: 1044,
      placa: 'QBX4F21',
      km: 84_371,
      custo: 480.5,
      chamadoNumero: 318,
      prestador: 'Borracharia credenciada Sinop',
      origem: 'manual',
      criadoPor: 'Ana Ribeiro',
    });
    expect((await listarOrdensServico())[0]!.numero).toBe(1044);
  });

  it('campos opcionais vazios viram null', async () => {
    const r = await criarOrdemServico({ ...valida, prestador: '', km: '', chamado: '' }, 'Ana');
    expect(r.ok && [r.os.prestador, r.os.km, r.os.chamadoNumero]).toEqual([null, null, null]);
  });

  it('recusa entrada inválida com mensagem por campo', async () => {
    const r = await criarOrdemServico(
      { ...valida, placa: 'x', tipo: 'lavagem', descricao: 'a', custo: '-1' },
      'Ana',
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erros).sort()).toEqual(['custo', 'descricao', 'placa', 'tipo']);
    expect((await listarOrdensServico()).length).toBe(2);
  });

  it('recusa placa que não está na frota', async () => {
    const r = await criarOrdemServico({ ...valida, placa: 'ZZZ9Z99' }, 'Ana');
    expect(r).toEqual({ ok: false, erros: { placa: 'Placa não encontrada na frota.' } });
  });
});
