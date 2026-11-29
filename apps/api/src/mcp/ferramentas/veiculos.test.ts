import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AGORA, F_SINOP, GESTOR, porNome, rodar } from '../../__fixtures__/mcp';
import type { AbastecimentosService } from '../../abastecimentos/abastecimentos.service';
import type { FichaVeiculoService } from '../../veiculos/ficha.service';
import type { VeiculosService } from '../../veiculos/veiculos.service';
import { ferramentasVeiculos } from './veiculos';

const V1 = 'c1000000-0000-4000-8000-000000000001';
const revisao = (dataEstimada: string | null) => ({
  kmAlvo: 20_000,
  faltaKm: 1500,
  dias: dataEstimada ? 30 : null,
  dataEstimada,
  base: 'intervalo' as const,
  intervaloKm: 10_000,
  kmPorDia: dataEstimada ? 50 : null,
  estimado: true as const,
});

const gestao = (placa: string, cartaoStatus: string, situacao = 'ativo') => ({
  id: V1,
  placa,
  marca: 'Toyota',
  modelo: 'Hilux',
  ano: 2024,
  situacao,
  frota: 'propria',
  vinculo: null,
  cartaoStatus,
  empresaId: null,
  filial: { id: F_SINOP, nome: 'Sinop' },
  departamento: { id: 'd1', nome: 'Serviços' },
  condutores: [{ pessoaId: 'p1', nome: 'João', principal: true }],
  kmAtual: 18_500,
  revisao: revisao('2026-12-20'),
  crlv: { situacao: 'liberado', vencimento: '2027-03-01', situacaoVencimento: 'em_dia' },
});

function montar() {
  const veiculos = {
    porPlaca: vi.fn().mockResolvedValue({ id: V1, placa: 'RQP3E45' }),
    detalhe: vi.fn().mockResolvedValue({ id: V1, placa: 'RQP3E45' }),
  };
  const ficha = {
    gestao: vi
      .fn()
      .mockResolvedValue([
        gestao('RQP3E45', 'liberado'),
        gestao('ABC1D23', 'bloqueado', 'bloqueado'),
      ]),
    ficha: vi.fn().mockResolvedValue({
      id: V1,
      placa: 'RQP3E45',
      marca: 'Toyota',
      modelo: 'Hilux',
      ano: 2024,
      situacao: 'ativo',
      cartaoStatus: 'bloqueado',
      cartaoMotivo: 'checklist atrasado',
      filial: { id: F_SINOP, nome: 'Sinop' },
      kmAtual: 18_500,
      kmNoMes: 900,
      consumoKmL: 9.87,
      gastoCombustivelMes: 1234.565,
      abastecimentosMes: 3,
      revisao: revisao(null),
      crlv: {
        situacao: 'nao_liberado',
        vencimento: '2026-12-01',
        situacaoVencimento: 'vence_em_breve',
      },
    }),
    condutores: vi.fn().mockResolvedValue([
      {
        pessoaId: 'p1',
        nome: 'João',
        principal: true,
        cargo: 'Mecânico',
        departamento: null,
        telefones: ['(66) 9****-0001'],
        cnhValidade: '2030-08-15',
        cnhSituacao: 'valida',
        checklists90d: 4,
        abastecimentos90d: 2,
      },
      {
        pessoaId: 'p2',
        nome: 'Maria',
        principal: false,
        cargo: null,
        departamento: null,
        telefones: [],
        cnhValidade: null,
        cnhSituacao: 'sem_dado',
        checklists90d: 0,
        abastecimentos90d: 0,
      },
    ]),
  };
  const abastecimento = (status: string, valor: number, ocorridoEm: string) => ({
    ocorridoEm: new Date(ocorridoEm),
    posto: 'Posto Trevo',
    cidade: 'Sinop',
    combustivel: 'diesel',
    produtoPrime: 'DIESEL S10',
    litros: 40.5,
    valor,
    precoLitro: 6.189,
    km: 18_000,
    status,
    motivoRecusa: status === 'recusado' ? 'Capacidade do tanque' : null,
  });
  const abastecimentos = {
    listar: vi
      .fn()
      .mockResolvedValue([
        abastecimento('aprovado', 250.65, '2026-11-20T02:00:00Z'),
        abastecimento('recusado', 0, '2026-11-10T12:00:00Z'),
      ]),
  };
  const lista = ferramentasVeiculos({
    veiculos: veiculos as unknown as VeiculosService,
    ficha: ficha as unknown as FichaVeiculoService,
    abastecimentos: abastecimentos as unknown as AbastecimentosService,
  });
  return { lista, veiculos, ficha, abastecimentos };
}

describe('ferramentas de veículos', () => {
  it('buscar_veiculo: normaliza placa, filtra cartão e monta a lista', async () => {
    const { lista, ficha } = montar();
    const f = porNome(lista, 'buscar_veiculo');
    const r = await rodar(f, { busca: 'abc-1d23', cartao: 'bloqueado' }, GESTOR);
    expect(ficha.gestao.mock.calls[0]![0]).toMatchObject({ busca: 'ABC1D23' });
    expect(r.artefato).toMatchObject({
      total: 1,
      items: [
        {
          title: 'ABC1D23',
          tone: 'critico',
          subtitle: 'Toyota Hilux · Sinop · Serviços',
          fields: [
            { label: 'Cartão', value: 'bloqueado' },
            { label: 'Km atual', value: 18_500, unit: 'km' },
            { label: 'Próxima revisão', value: '20/12/2026 (faltam 1.500 km, estimada)' },
            { label: 'CRLV', value: 'em dia' },
            { label: 'Condutores', value: 'João' },
          ],
        },
      ],
    });
    await rodar(f, { busca: 'hilux' }, GESTOR);
    expect(ficha.gestao.mock.calls[1]![0]).toMatchObject({ busca: 'hilux' });
    ficha.gestao.mockResolvedValueOnce([]);
    expect((await rodar(f, {}, GESTOR)).resumo).toMatch(/^Nenhum veículo/);
  });

  it('ficha_veiculo: pela placa, com km, consumo, revisão, CRLV e condutores mascarados', async () => {
    const { lista, veiculos, ficha } = montar();
    const r = await rodar(porNome(lista, 'ficha_veiculo'), { placa: 'RQP3E45' }, GESTOR);
    expect(veiculos.porPlaca).toHaveBeenCalledWith('RQP3E45', GESTOR, {
      filialIds: [F_SINOP],
      departamentoIds: undefined,
    });
    expect(ficha.ficha).toHaveBeenCalledWith(V1, GESTOR, AGORA);
    const itens = (r.artefato as { items: { fields: { label: string; value: unknown }[] }[] })
      .items;
    expect(itens).toHaveLength(3);
    expect(itens[0]!.fields).toEqual(
      expect.arrayContaining([
        { label: 'Combustível no mês', value: 123457, unit: 'centavos' },
        { label: 'Km por dia', value: null, unit: 'km' },
        { label: 'CRLV', value: 'vence em breve (vence 01/12/2026)' },
        { label: 'Cartão', value: 'bloqueado: checklist atrasado' },
        { label: 'Próxima revisão', value: 'faltam 1.500 km' },
      ]),
    );
    expect(itens[1]).toMatchObject({
      title: 'João (principal)',
      subtitle: 'Mecânico',
      fields: [
        { label: 'CNH', value: 'válida até 15/08/2030' },
        { label: 'Telefone', value: '(66) 9****-0001' },
        {},
      ],
    });
    expect(itens[2]).toMatchObject({ fields: [{ value: 'sem dado' }, { value: null }, {}] });
    expect(r.resumo).toContain('Condutores: João, Maria.');
    expect(r.resumo).toContain('9,9 km/l');
  });

  it('ficha_veiculo: exige placa ou id; pelo id usa o detalhe; fora da área = 404', async () => {
    const { lista, veiculos, ficha } = montar();
    const f = porNome(lista, 'ficha_veiculo');
    expect(() => f.entrada.parse({})).toThrow('Informe placa ou veiculo_id.');
    ficha.condutores.mockResolvedValueOnce([]);
    const r = await rodar(f, { veiculo_id: V1 }, GESTOR);
    expect(veiculos.detalhe).toHaveBeenCalled();
    expect(r.resumo).toContain('Sem condutor vinculado.');
    veiculos.porPlaca.mockRejectedValueOnce(new NotFoundException('Veículo não encontrado.'));
    await expect(rodar(f, { placa: 'ZZZ9Z99' }, GESTOR)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('abastecimentos_veiculo: últimos 30 dias por padrão, valores em centavos e totais', async () => {
    const { lista, abastecimentos } = montar();
    const r = await rodar(porNome(lista, 'abastecimentos_veiculo'), { placa: 'RQP3E45' }, GESTOR);
    const filtros = abastecimentos.listar.mock.calls[0]![0];
    expect(filtros).toMatchObject({
      veiculoId: V1,
      desde: new Date('2026-10-22T00:00:00Z'),
      ate: new Date('2026-11-20T00:00:00Z'),
      limite: 30,
    });
    expect(abastecimentos.listar.mock.calls[0]![1]).toEqual({
      filialIds: [F_SINOP],
      departamentoIds: undefined,
    });
    expect(r.artefato).toMatchObject({
      period: { from: '2026-10-22', to: '2026-11-20' },
      rows: [
        { data: '2026-11-19', valor: 25065, preco_litro: 619, combustivel: 'DIESEL S10' },
        { status: 'recusado', motivo: 'Capacidade do tanque' },
      ],
      totals: { litros: 40.5, valor: 25065 },
      total: 2,
    });
    expect(r.resumo).toContain('1 recusado(s)');
    expect(r.resumo).toContain('Último: 19/11/2026');
  });

  it('abastecimentos_veiculo: sem resultado no período', async () => {
    const { lista, abastecimentos } = montar();
    abastecimentos.listar.mockResolvedValueOnce([]);
    const r = await rodar(
      porNome(lista, 'abastecimentos_veiculo'),
      { veiculo_id: V1, desde: '2026-01-01', ate: '2026-01-31' },
      GESTOR,
    );
    expect(r.resumo).toBe('Nenhum abastecimento de RQP3E45 de 01/01/2026 a 31/01/2026.');
  });
});
