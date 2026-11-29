import { describe, expect, it } from 'vitest';
import { IDS, VEICULOS_JSON, detalhe, emprestimo } from './__fixtures__/emprestimos';
import {
  TODOS_SETORES,
  acaoDaLinha,
  badgeDaSituacao,
  chaveEquipe,
  contagem,
  dataCurta,
  equipesNecessarias,
  errosDoPedido,
  opcoesFilial,
  opcoesSetor,
  pedidoSchema,
  resumoPedido,
  rotuloNivel,
  rotuloVeiculo,
  textoDiferenca,
  tituloTabela,
  veiculosDaCascata,
  visaoDaSessao,
} from './tela';

const veiculos = VEICULOS_JSON;

describe('visão e rótulos', () => {
  it('visão por nível (#127)', () => {
    expect(visaoDaSessao(['gestor_filial'])).toEqual({ pede: true, autoriza: false, ve: true });
    expect(visaoDaSessao(['gestao_frota'])).toEqual({ pede: true, autoriza: true, ve: true });
    expect(visaoDaSessao(['diretoria'])).toEqual({ pede: false, autoriza: false, ve: false });
    expect(visaoDaSessao(['condutor']).ve).toBe(false);
  });

  it('badges por situação', () => {
    expect(badgeDaSituacao('solicitado')).toEqual({
      variante: 'atencao',
      rotulo: 'Aguardando autorização',
    });
    expect(badgeDaSituacao('recusado').variante).toBe('critico');
    expect(badgeDaSituacao('saida_pendente').variante).toBe('info');
    expect(badgeDaSituacao('devolucao_pendente').variante).toBe('info');
    expect(badgeDaSituacao('emprestado').variante).toBe('ok');
    expect(badgeDaSituacao('devolvido').variante).toBe('ok');
    expect(badgeDaSituacao('cancelado').variante).toBe('neutro');
  });

  it('textos curtos', () => {
    expect(contagem(1)).toBe('1 veículo');
    expect(contagem(4)).toBe('4 veículos');
    expect(resumoPedido({ dias: 1, motivo: 'x' })).toBe('1 dia · x');
    expect(rotuloNivel('C')).toBe('Cheio');
    expect(rotuloNivel(null)).toBe('—');
    expect(dataCurta(new Date('2025-11-27T16:00:00Z'))).toBe('27/11');
    expect(rotuloVeiculo(veiculos[1]!)).toBe('TST2B22 · Toro · Peças · bloqueado');
  });
});

describe('cascata filial → setor → veículo', () => {
  it('filiais em ordem com a contagem', () => {
    expect(opcoesFilial(veiculos)).toEqual([
      { valor: IDS.sorriso, rotulo: 'Lucas do Rio Verde · 1 veículo' },
      { valor: IDS.sinop, rotulo: 'Sinop · 2 veículos' },
    ]);
  });

  it('setores da filial, começando por "Todos os setores"', () => {
    expect(opcoesSetor(veiculos, null)).toEqual([]);
    expect(opcoesSetor(veiculos, IDS.sinop)).toEqual([
      { valor: TODOS_SETORES, rotulo: 'Todos os setores · 2 veículos' },
      { valor: IDS.comercial, rotulo: 'Comercial · 1 veículo' },
      { valor: IDS.pecas, rotulo: 'Peças · 1 veículo' },
    ]);
  });

  it('veículos pela filial e pelo setor', () => {
    expect(veiculosDaCascata(veiculos, null, null)).toEqual([]);
    expect(veiculosDaCascata(veiculos, IDS.sinop, TODOS_SETORES)).toHaveLength(2);
    expect(veiculosDaCascata(veiculos, IDS.sinop, IDS.pecas).map((v) => v.placa)).toEqual([
      'TST2B22',
    ]);
  });
});

describe('errosDoPedido', () => {
  const equipe = [{ id: IDS.carlos, nome: 'Carlos' }];
  const ok = {
    veiculoId: IDS.strada,
    paraDepartamentoId: IDS.servicos,
    condutorId: IDS.carlos,
    dias: '3',
    motivo: 'x',
  };

  it('pedido completo não tem erro', () => {
    expect(errosDoPedido(ok, veiculos, equipe)).toEqual([]);
  });

  it('mesmas mensagens da API', () => {
    expect(errosDoPedido({ ...ok, veiculoId: null }, veiculos, equipe)).toEqual([
      'Escolha o veículo.',
    ]);
    expect(errosDoPedido({ ...ok, veiculoId: veiculos[1]!.id }, veiculos, equipe)).toEqual([
      'Veículo bloqueado: o setor dono precisa fazer o checklist semanal antes.',
    ]);
    expect(errosDoPedido({ ...ok, condutorId: 'outra' }, veiculos, equipe)).toEqual([
      'Escolha quem da sua equipe vai usar.',
    ]);
    expect(errosDoPedido({ ...ok, dias: '' }, veiculos, equipe)).toEqual([
      'Informe de 1 a 365 dias.',
    ]);
    expect(errosDoPedido({ ...ok, dias: '400' }, veiculos, equipe)).toEqual([
      'Informe de 1 a 365 dias.',
    ]);
    expect(errosDoPedido({ ...ok, paraDepartamentoId: null }, veiculos, equipe)[0]).toBe(
      'Escolha o departamento.',
    );
  });

  it('o schema do servidor aceita de 1 a 365 dias', () => {
    expect(pedidoSchema.safeParse({ ...ok, dias: 365 }).success).toBe(true);
    const r = pedidoSchema.safeParse({ ...ok, dias: 0 });
    expect(r.success || r.error.issues[0]!.message).toBe('Informe de 1 a 365 dias.');
  });
});

describe('ações da linha e equipes', () => {
  it('designar saída, devolver ou texto de quem está com a tarefa', () => {
    const saida = emprestimo({ situacao: 'saida_pendente', acoes_permitidas: ['designar_saida'] });
    expect(acaoDaLinha(saida)).toEqual({
      tipo: 'designar_saida',
      chave: chaveEquipe(IDS.sinop, IDS.comercial),
      atual: null,
    });
    const devolver = emprestimo({ situacao: 'emprestado', acoes_permitidas: ['pedir_devolucao'] });
    expect(acaoDaLinha(devolver)).toEqual({
      tipo: 'devolver',
      chave: chaveEquipe(IDS.sinop, IDS.servicos),
    });
    expect(
      acaoDaLinha(
        emprestimo({
          situacao: 'saida_pendente',
          acoes_permitidas: [],
          saida_executor: { id: IDS.joao, nome: 'João' } as never,
        }),
      ),
    ).toEqual({
      tipo: 'texto',
      texto: 'Checklist de saída com João',
    });
    expect(
      acaoDaLinha(emprestimo({ situacao: 'saida_pendente', acoes_permitidas: [] })),
    ).toMatchObject({ tipo: 'texto' });
    expect(
      acaoDaLinha(
        emprestimo({
          situacao: 'devolucao_pendente',
          acoes_permitidas: [],
          devolucao_executor: { id: IDS.carlos, nome: 'Carlos' } as never,
        }),
      ),
    ).toEqual({
      tipo: 'texto',
      texto: 'Checklist de devolução com Carlos',
    });
    expect(acaoDaLinha(emprestimo())).toBeNull();
    expect(equipesNecessarias([saida, devolver, saida])).toEqual([
      { filialId: IDS.sinop, departamentoId: IDS.comercial },
      { filialId: IDS.sinop, departamentoId: IDS.servicos },
    ]);
  });

  it('título da tabela', () => {
    expect(tituloTabela(visaoDaSessao(['gestao_frota']), [])).toBe('Todos os empréstimos');
    expect(tituloTabela(visaoDaSessao(['gestor_filial']), [{ nome: 'Serviços' }])).toBe(
      'Empréstimos do Serviços',
    );
    expect(tituloTabela(visaoDaSessao(['gestor_filial']), [{ nome: 'A' }, { nome: 'B' }])).toBe(
      'Empréstimos dos seus setores',
    );
  });
});

describe('textoDiferenca', () => {
  it('crítico com problema novo; ok sem', () => {
    expect(textoDiferenca(detalhe())).toEqual({
      variante: 'critico',
      texto:
        '398 km rodados · combustível C → 1/2 · problema novo: Pneus em bom estado? Responsável: gestor do Serviços.',
    });
    const d = detalhe();
    expect(
      textoDiferenca({ ...d, diferenca: { ...d.diferenca!, problemasNovos: ['A', 'B'] } })!.texto,
    ).toContain('problemas novos: A; B. Responsável');
    expect(
      textoDiferenca({ ...d, diferenca: { ...d.diferenca!, kmRodados: 1200, problemasNovos: [] } }),
    ).toEqual({
      variante: 'ok',
      texto: '1.200 km rodados · combustível C → 1/2 · sem problema novo.',
    });
    expect(textoDiferenca({ ...d, diferenca: null })).toBeNull();
  });
});
