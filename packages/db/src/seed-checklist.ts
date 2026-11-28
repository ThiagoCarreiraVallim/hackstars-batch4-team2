// Modelo padrão C1 (checklist semanal obrigatório), igual ao formulário de papel do cliente
// (CONHECIMENTO-CLIENTE.md §B e VALIDACAO-CLIENTE.md §3.6-3.7). O gestor edita depois.
import type {
  checklistBlocos,
  checklistFotosExigidas,
  checklistItens,
  checklistModelos,
} from './schema';

export const MODELO_C1_ID = '7c000000-0000-4000-8000-000000000001';

const id = (prefixo: string, n: number) =>
  `${prefixo.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

const FOTOS_C1: [posicao: string, rotulo: string, instrucao: string][] = [
  ['frente', 'Frente', 'Afaste uns 3 passos e pegue a frente inteira, com a placa legível.'],
  ['lateral_direita', 'Lateral direita', 'Pegue o lado direito inteiro, das rodas ao teto.'],
  ['lateral_esquerda', 'Lateral esquerda', 'Pegue o lado esquerdo inteiro, das rodas ao teto.'],
  ['traseira', 'Traseira', 'Pegue a traseira inteira, com a placa legível.'],
  [
    'painel_hodometro',
    'Painel (hodômetro e combustível)',
    'Com o carro ligado, foto do painel mostrando o km e o nível de combustível.',
  ],
];

const BLOCOS_C1: [titulo: string, itens: string[]][] = [
  [
    'Luzes e sinais',
    [
      'Farol esquerdo',
      'Farol direito',
      'Pisca esquerdo',
      'Pisca direito',
      'Lanterna esquerda',
      'Lanterna direita',
      'Luz de freio',
      'Luz de placa',
      'Buzina',
    ],
  ],
  [
    'Níveis e fluidos',
    [
      'Óleo do motor',
      'Óleo hidráulico',
      'Água do para-brisa',
      'Fluido de freio',
      'Líquido de arrefecimento',
    ],
  ],
  [
    'Cabine e conforto',
    [
      'Ar-condicionado',
      'Retrovisor interno',
      'Retrovisor esquerdo',
      'Retrovisor direito',
      'Limpador de para-brisa',
      'Vidros laterais',
      'Para-brisa traseiro',
      'Para-brisa dianteiro',
      'Vidros elétricos',
      'Rádio',
      'Estofamento dos bancos',
      'Tapetes',
      'Forro interno',
      'Cintos de segurança',
      'Limpeza interior e exterior',
    ],
  ],
  [
    'Segurança e ferramentas',
    [
      'Macaco',
      'Chave de roda',
      'Estepe',
      'Triângulo',
      'Extintor',
      'Bateria',
      'Indicadores do painel',
    ],
  ],
  [
    'Documentos e cartões',
    [
      'Documento do veículo',
      'Manual do carro',
      'Cartão do seguro',
      'Cartão de abastecimento',
      'Cartão de estacionamento',
      'GPS',
      'Chave de ignição',
    ],
  ],
];

/** "Óleo do motor" → "oleo_do_motor". */
export function codigoItem(rotulo: string): string {
  return rotulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function gerarChecklistPadrao() {
  const checklistModelosRows: (typeof checklistModelos.$inferInsert)[] = [
    {
      id: MODELO_C1_ID,
      codigo: 'c1-semanal',
      nome: 'Checklist semanal (C1)',
      descricao:
        'Inspeção visual semanal obrigatória: fotos externas, painel e itens com problema.',
      categoria: 'obrigatorio',
      obrigatorio: true,
      periodicidadeDias: 7,
      toleranciaHoras: 0,
      versao: 1,
      regras: [
        {
          se: { item: 'km', resposta: 'divergente' },
          entao: 'pedir_foto',
          alvo: 'painel_hodometro',
        },
      ],
      atualizadoPor: 'seed',
      simulado: true,
    },
  ];

  const blocos: (typeof checklistBlocos.$inferInsert)[] = [];
  const itens: (typeof checklistItens.$inferInsert)[] = [];
  let n = 0;
  [...BLOCOS_C1, ['Outros', []] as [string, string[]]].forEach(([titulo, rotulos], b) => {
    const blocoId = id('7d', b + 1);
    blocos.push({ id: blocoId, modeloId: MODELO_C1_ID, titulo, ordem: b + 1, simulado: true });
    const linhas = rotulos.length
      ? rotulos.map((rotulo) => ({ rotulo, tipo: 'ok_nok' as const }))
      : [{ rotulo: 'Outros problemas', tipo: 'texto' as const }];
    linhas.forEach(({ rotulo, tipo }, i) => {
      itens.push({
        id: id('7e', ++n),
        blocoId,
        codigo: codigoItem(rotulo),
        rotulo,
        tipo,
        obrigatorio: false,
        ordem: i + 1,
        simulado: true,
      });
    });
  });

  const fotos: (typeof checklistFotosExigidas.$inferInsert)[] = FOTOS_C1.map(
    ([posicao, rotulo, instrucao], i) => ({
      id: id('7f', i + 1),
      modeloId: MODELO_C1_ID,
      posicao,
      rotulo,
      instrucao,
      fotosModelo: [],
      obrigatoria: true,
      ordem: i + 1,
      simulado: true,
    }),
  );

  return {
    checklistModelos: checklistModelosRows,
    checklistBlocos: blocos,
    checklistItens: itens,
    checklistFotosExigidas: fotos,
  };
}
