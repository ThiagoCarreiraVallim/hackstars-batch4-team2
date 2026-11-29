import { describe, expect, it } from 'vitest';
import {
  EMPRESTIMO_SITUACOES,
  EMPRESTIMO_SITUACAO_ROTULOS,
  type EmprestimoSituacao,
} from '../schemas';
import {
  EMPRESTIMO_ACOES,
  TransicaoEmprestimoInvalida,
  acaoValida,
  codigoEmprestimo,
  devolucaoPrevista,
  diferencaSaidaDevolucao,
  emprestimoAtivo,
  formatarKm,
  problemasDoChecklist,
  proximaSituacao,
  validarChecklistEmprestimo,
  validarPedido,
  type EmprestimoAcao,
  type PedidoEmprestimo,
} from './emprestimo';

const VALIDAS: [EmprestimoSituacao | null, EmprestimoAcao, EmprestimoSituacao][] = [
  [null, 'solicitar', 'solicitado'],
  ['solicitado', 'autorizar', 'saida_pendente'],
  ['solicitado', 'recusar', 'recusado'],
  ['saida_pendente', 'designar_saida', 'saida_pendente'],
  ['saida_pendente', 'checklist_saida', 'emprestado'],
  ['emprestado', 'pedir_devolucao', 'devolucao_pendente'],
  ['devolucao_pendente', 'checklist_devolucao', 'devolvido'],
  ['solicitado', 'cancelar', 'cancelado'],
  ['saida_pendente', 'cancelar', 'cancelado'],
];

describe('proximaSituacao', () => {
  it.each(VALIDAS)('%s + %s → %s', (de, acao, para) => {
    expect(proximaSituacao(de, acao)).toBe(para);
    expect(acaoValida(de, acao)).toBe(true);
  });

  const todas: (EmprestimoSituacao | null)[] = [null, ...EMPRESTIMO_SITUACOES];
  const invalidas = todas.flatMap((de) =>
    EMPRESTIMO_ACOES.filter((a) => !VALIDAS.some(([d, x]) => d === de && x === a)).map(
      (a) => [de, a] as const,
    ),
  );

  it.each(invalidas)('%s + %s é inválida', (de, acao) => {
    expect(() => proximaSituacao(de, acao)).toThrow(TransicaoEmprestimoInvalida);
    expect(acaoValida(de, acao)).toBe(false);
  });

  it('mensagens em pt-BR', () => {
    expect(() => proximaSituacao('emprestado', 'autorizar')).toThrow(
      'Este empréstimo não está aguardando autorização.',
    );
    expect(() => proximaSituacao('solicitado', 'solicitar')).toThrow(
      'Este empréstimo já foi pedido.',
    );
    expect(() => proximaSituacao('emprestado', 'cancelar')).toThrow(
      'Só dá para cancelar antes da saída do veículo.',
    );
    expect(() => proximaSituacao('solicitado', 'checklist_saida')).toThrow(
      'Este empréstimo não está aguardando o checklist de saída.',
    );
    expect(() => proximaSituacao('solicitado', 'pedir_devolucao')).toThrow(
      'Este veículo não está emprestado agora.',
    );
    expect(() => proximaSituacao('emprestado', 'checklist_devolucao')).toThrow(
      'Este empréstimo não está aguardando o checklist de devolução.',
    );
  });
});

describe('auxiliares', () => {
  it('situações ativas', () => {
    expect(EMPRESTIMO_SITUACOES.filter(emprestimoAtivo)).toEqual([
      'solicitado',
      'saida_pendente',
      'emprestado',
      'devolucao_pendente',
    ]);
  });

  it('todo estado tem rótulo', () => {
    expect(EMPRESTIMO_SITUACAO_ROTULOS.solicitado).toBe('Aguardando autorização');
    expect(Object.keys(EMPRESTIMO_SITUACAO_ROTULOS)).toEqual([...EMPRESTIMO_SITUACOES]);
  });

  it('código EMP-0001', () => {
    expect(codigoEmprestimo(1)).toBe('EMP-0001');
    expect(codigoEmprestimo(12345)).toBe('EMP-12345');
  });

  it('devolução prevista soma os dias', () => {
    expect(devolucaoPrevista(new Date('2025-11-28T12:00:00Z'), 3).toISOString()).toBe(
      '2025-12-01T12:00:00.000Z',
    );
  });

  it('formata km com ponto', () => {
    expect(formatarKm(12345)).toBe('12.345');
    expect(formatarKm(1234567)).toBe('1.234.567');
    expect(formatarKm(398)).toBe('398');
  });
});

const PEDIDO_OK: PedidoEmprestimo = {
  veiculo: { departamentoId: 'comercial' },
  emprestimoAtivo: false,
  bloqueado: false,
  paraDepartamentoId: 'servicos',
  condutorId: 'c1',
  dias: 3,
  motivo: 'Atendimento em campo',
};

describe('validarPedido', () => {
  it('pedido completo não tem erro', () => {
    expect(validarPedido(PEDIDO_OK)).toEqual([]);
  });

  it('todas as mensagens', () => {
    expect(validarPedido({ ...PEDIDO_OK, veiculo: null })).toEqual(['Escolha o veículo.']);
    expect(validarPedido({ ...PEDIDO_OK, emprestimoAtivo: true })).toEqual([
      'Este veículo já está em empréstimo.',
    ]);
    expect(validarPedido({ ...PEDIDO_OK, bloqueado: true })).toEqual([
      'Veículo bloqueado: o setor dono precisa fazer o checklist semanal antes.',
    ]);
    expect(validarPedido({ ...PEDIDO_OK, paraDepartamentoId: 'comercial' })).toEqual([
      'O veículo já é do seu departamento.',
    ]);
    expect(validarPedido({ ...PEDIDO_OK, condutorId: null })).toEqual([
      'Escolha quem da sua equipe vai usar.',
    ]);
    expect(validarPedido({ ...PEDIDO_OK, motivo: '   ' })).toEqual(['Informe o motivo.']);
  });

  it.each([0, 366, 2.5, null, undefined])('dias %s fora de 1 a 365', (dias) => {
    expect(validarPedido({ ...PEDIDO_OK, dias })).toEqual(['Informe de 1 a 365 dias.']);
  });

  it.each([1, 30, 365])('aceita %s dias', (dias) => {
    expect(validarPedido({ ...PEDIDO_OK, dias })).toEqual([]);
  });

  it('mesmo departamento em outra filial é outro setor', () => {
    const mesmoDepto = {
      ...PEDIDO_OK,
      veiculo: { departamentoId: 'servicos', filialId: 'sorriso' },
      paraDepartamentoId: 'servicos',
    };
    expect(validarPedido({ ...mesmoDepto, paraFilialId: 'sinop' })).toEqual([]);
    expect(validarPedido({ ...mesmoDepto, paraFilialId: 'sorriso' })).toEqual([
      'O veículo já é do seu departamento.',
    ]);
  });
});

const PERGUNTAS = [
  { codigo: 'dano_lataria', rotulo: 'Algum dano novo na lataria?', problemaQuando: 'sim' as const },
  { codigo: 'pneus_ok', rotulo: 'Pneus em bom estado?', problemaQuando: 'nao' as const },
];

describe('problemasDoChecklist', () => {
  it('resposta de problema vira problema', () => {
    expect(
      problemasDoChecklist(PERGUNTAS, [
        { item: 'dano_lataria', valor: 'sim' },
        { item: 'pneus_ok', valor: 'nao' },
      ]),
    ).toEqual(['Algum dano novo na lataria?', 'Pneus em bom estado?']);
    expect(
      problemasDoChecklist(PERGUNTAS, [
        { item: 'dano_lataria', valor: 'nao' },
        { item: 'pneus_ok', valor: 'sim' },
      ]),
    ).toEqual([]);
    expect(problemasDoChecklist(PERGUNTAS, [])).toEqual([]);
  });
});

describe('validarChecklistEmprestimo', () => {
  const base = {
    fotosExigidas: [
      { posicao: 'frente', rotulo: 'Frente' },
      { posicao: 'traseira', rotulo: 'Traseira' },
    ],
    fotosEnviadas: ['frente', 'traseira'],
    km: 12_400,
    kmMinimo: 12_345,
    nivelCombustivel: 'C' as const,
    perguntas: PERGUNTAS,
    respostas: [
      { item: 'dano_lataria', valor: 'nao' as const },
      { item: 'pneus_ok', valor: 'sim' as const },
    ],
  };

  it('completo não tem erro', () => {
    expect(validarChecklistEmprestimo(base)).toEqual([]);
  });

  it('foto faltando, hodômetro menor, combustível e pergunta sem resposta', () => {
    expect(
      validarChecklistEmprestimo({
        ...base,
        fotosEnviadas: ['traseira'],
        km: 12_000,
        nivelCombustivel: null,
        respostas: [{ item: 'dano_lataria', valor: 'nao' }],
      }),
    ).toEqual([
      'Falta a foto: Frente.',
      'O hodômetro não pode ser menor que 12.345 km.',
      'Informe o nível de combustível.',
      'Responda: Pneus em bom estado?',
    ]);
  });

  it('sem hodômetro', () => {
    expect(validarChecklistEmprestimo({ ...base, km: null })).toEqual(['Informe o hodômetro.']);
  });
});

describe('diferencaSaidaDevolucao', () => {
  it('km rodados, combustível e problemas novos', () => {
    expect(
      diferencaSaidaDevolucao(
        { km: 12_000, nivelCombustivel: 'C', problemas: ['Algum dano novo na lataria?'] },
        {
          km: 12_398,
          nivelCombustivel: '1/2',
          problemas: ['Algum dano novo na lataria?', 'Pneus em bom estado?'],
        },
      ),
    ).toEqual({
      kmRodados: 398,
      combustivel: 'C → 1/2',
      problemasNovos: ['Pneus em bom estado?'],
    });
  });

  it('km nunca negativo', () => {
    expect(
      diferencaSaidaDevolucao(
        { km: 100, nivelCombustivel: 'R', problemas: [] },
        { km: 50, nivelCombustivel: 'R', problemas: [] },
      ).kmRodados,
    ).toBe(0);
  });
});
