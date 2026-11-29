import { describe, expect, it } from 'vitest';
import { criarAnonimizador } from '../prime-export/anonimizar';
import { gerarXlsx, type ValorFixture } from './__fixtures__/xlsx';
import { importarBasePessoas } from './base-pessoas';
import { lerXlsx, type Aba } from './xlsx';

const CHAVE = 'chave-de-teste-com-32-caracteres-ok!';
const anonimizador = criarAnonimizador(CHAVE);
const opcoes = { anonimizador, empresa: 'amazonia' };

const CAB = [
  'NOME',
  'UNIDADE',
  'SETOR',
  'CARGO',
  'CATEGORIA CNH',
  'VALIDADE CNH',
  'SITUAÇÃO',
  'CELULAR',
  'CPF',
  'MATRÍCULA',
  'CNH',
  'E-MAIL',
  'NASCIMENTO',
];

/** Pessoas inventadas (SIMULADO): nomes, celulares, CPFs, CNHs e e-mails fictícios. */
const ENTRADA = {
  nomes: ['Zuleica Teste Inventada', 'Godofredo Exemplo Ficticio', 'Clotilde Simulacro Falso'],
  celulares: ['(65) 98888-1111', '65 97777-2222', '(66) 3333-4444'],
  cpfs: ['123.456.789-09', '98765432100'],
  cnhs: ['01234567891', '55566677788'],
  emails: ['zuleica@exemplo.invalid'],
  nascimentos: ['01/02/1980'],
  matriculas: ['MAT-777'],
};

const LINHAS: ValorFixture[][] = [
  ['BASE DE PESSOAS (SIMULADO)'],
  [],
  CAB,
  [
    ENTRADA.nomes[0],
    'X01 - SERVIÇOS',
    'Serviços',
    'Mecânico',
    'ab',
    new Date(Date.UTC(2027, 5, 30)),
    'Ativo',
    ENTRADA.celulares[0],
    ENTRADA.cpfs[0],
    null,
    ENTRADA.cnhs[0],
    ENTRADA.emails[0],
    ENTRADA.nascimentos[0],
  ],
  [
    ENTRADA.nomes[1],
    'X02  PEÇAS',
    'Diretoria',
    null,
    'B',
    '31/12/2026',
    'desligado',
    ENTRADA.celulares[1],
    null,
    ENTRADA.matriculas[0],
    ENTRADA.cnhs[1],
    null,
    null,
  ],
  [
    ENTRADA.nomes[2],
    'X03-OFICINA',
    'Cozinha',
    'Auxiliar',
    null,
    null,
    null,
    ENTRADA.celulares[2],
    null,
    null,
    null,
    null,
    null,
  ],
  [
    'Pessoa Ignorada Inventada',
    'AMAZ08 - SERVICOS',
    'Serviços',
    null,
    null,
    null,
    'sim',
    null,
    ENTRADA.cpfs[1],
    null,
    null,
    null,
    null,
  ],
  // mesma pessoa (mesmo CPF) de novo: erro
  [
    ENTRADA.nomes[0],
    'X01 - SERVIÇOS',
    null,
    null,
    null,
    null,
    null,
    null,
    ENTRADA.cpfs[0],
    null,
    null,
    null,
    null,
  ],
  // erros: situação, validade, categoria e CPF inválidos
  [
    'Erro Inventado Silva',
    'X04',
    null,
    null,
    'Z',
    'ontem',
    'talvez',
    '123',
    '123456789012',
    null,
    '123456789012',
    null,
    null,
  ],
  [null, null, null, null, null, null, null, null, null, null, null, 'só e-mail', null],
];

describe('importarBasePessoas', () => {
  it('pseudonimiza nome, celular e CNH; CPF só vira chave (igual à do Prime)', async () => {
    const abas = await lerXlsx(await gerarXlsx([{ nome: 'Pessoas', linhas: LINHAS }]));
    const r = importarBasePessoas(abas, opcoes);
    expect(r.totalLinhas).toBe(6);
    expect(r.validos.map((v) => v.linha)).toEqual([4, 5, 6]);
    const [com, matricula, semId] = r.validos;

    expect(com).toMatchObject({
      aba: 'Pessoas',
      chaveAnonima: anonimizador.identificador('pessoa', 'cpf:12345678909'),
      nome: anonimizador.nome(ENTRADA.nomes[0]!),
      telefone: anonimizador.telefone(ENTRADA.celulares[0]!),
      cnh: anonimizador.cnh(ENTRADA.cnhs[0]!),
      cnhCategoria: 'AB',
      cnhValidade: new Date(Date.UTC(2027, 5, 30)),
      unidade: 'X01 - SERVIÇOS',
      unidadeCodigo: 'X01',
      setor: 'Serviços',
      departamento: 'servicos',
      cargo: 'Mecânico',
      ativo: true,
      semIdentificador: false,
    });
    // a chave com CPF é a mesma do importar:prime (outro anonimizador, mesma chave secreta)
    expect(com!.chaveAnonima).toBe(
      criarAnonimizador(CHAVE).identificador('pessoa', 'cpf:12345678909'),
    );
    expect(com!.telefone).toMatch(/^99965\d{9}$/);

    expect(matricula).toMatchObject({
      chaveAnonima: anonimizador.identificador('pessoa', 'base:amazonia:MAT-777'),
      unidade: 'X02 PEÇAS',
      unidadeCodigo: 'X02',
      departamento: 'administrativo',
      cnhValidade: new Date(Date.UTC(2026, 11, 31)),
      ativo: false,
      cargo: null,
    });

    expect(semId).toMatchObject({
      chaveAnonima: anonimizador.identificador(
        'pessoa',
        'base:amazonia:X03:clotilde simulacro falso',
      ),
      // sem CNH: fictício a partir da chave (a coluna é obrigatória no banco)
      cnh: anonimizador.cnh(semId!.chaveAnonima),
      unidadeCodigo: 'X03',
      setor: 'Cozinha',
      departamento: null,
      ativo: true,
      semIdentificador: true,
    });
    expect(semId!.cnh).toMatch(/^\d{11}$/);

    expect(r.erros).toEqual([
      { aba: 'Pessoas', linha: 8, mensagens: ['pessoa repetida (já em Pessoas, linha 4)'] },
      {
        aba: 'Pessoas',
        linha: 9,
        mensagens: [
          'CPF inválido',
          'CNH com mais de 11 dígitos',
          'CATEGORIA CNH inválida',
          'VALIDADE CNH inválida',
          'SITUAÇÃO inválida',
        ],
      },
    ]);
    expect(r.avisos).toEqual([
      'coluna ignorada: "E-MAIL" (aba Pessoas)',
      'coluna ignorada: "NASCIMENTO" (aba Pessoas)',
      'linha 6 (aba Pessoas): SETOR desconhecido: "Cozinha"; sem departamento',
      'linha 6 (aba Pessoas): sem CPF nem matrícula: troca de nome cria outra pessoa',
      'linha 7 (aba Pessoas): unidade inexistente: AMAZ08; linha ignorada',
    ]);
  });

  it('LGPD: nenhum nome, celular, CPF, CNH ou coluna descartada de entrada sai no resultado', async () => {
    const abas = await lerXlsx(await gerarXlsx([{ nome: 'Pessoas', linhas: LINHAS }]));
    const r = importarBasePessoas(abas, opcoes);
    const saida = JSON.stringify(r);
    const digitos = (v: string) => v.replace(/\D/g, '');
    const proibidos = [
      ...ENTRADA.nomes,
      'Pessoa Ignorada Inventada',
      'Erro Inventado Silva',
      ...ENTRADA.emails,
      ...ENTRADA.nascimentos,
      'só e-mail',
      ...[...ENTRADA.celulares, ...ENTRADA.cpfs, ...ENTRADA.cnhs].flatMap((v) => [v, digitos(v)]),
      // celular sem DDD (8 ou 9 últimos dígitos) também não pode aparecer
      ...ENTRADA.celulares.map((v) => digitos(v).slice(2)),
      '123456789012',
    ];
    for (const valor of proibidos) expect(saida, valor).not.toContain(valor);
    // sobrenomes também: nenhum pedaço do nome original
    for (const nome of ENTRADA.nomes) {
      for (const parte of nome.split(' ')) expect(saida, parte).not.toContain(parte);
    }
  });

  it('celular que o anonimizador não aceita: telefone null e aviso com linha e coluna', () => {
    const r = importarBasePessoas(
      [
        {
          nome: 'Base',
          linhas: [
            ['Nome', 'Unidade', 'Telefone', 'Registro'],
            ['Fulana Inventada', 'X09', '12345', '00042'],
          ],
        },
      ],
      opcoes,
    );
    expect(r.erros).toEqual([]);
    expect(r.validos[0]).toMatchObject({
      telefone: null,
      chaveAnonima: anonimizador.identificador('pessoa', 'base:amazonia:42'),
      cnhCategoria: null,
      cnhValidade: null,
      setor: null,
      departamento: null,
    });
    expect(r.avisos).toEqual(['linha 2 (aba Base): CELULAR inválido; gravado sem telefone']);
  });

  it('só a 1ª aba; cabeçalho sem UNIDADE ou ausente = erro sem nenhuma linha', () => {
    const semUnidade: Aba[] = [
      { nome: 'A', linhas: [['lista'], ['NOME', 'SETOR'], ['Fulano', 'Peças']] },
      {
        nome: 'B',
        linhas: [
          ['NOME', 'UNIDADE'],
          ['Fulano', 'X01'],
        ],
      },
    ];
    const r = importarBasePessoas(semUnidade, opcoes);
    expect(r.validos).toEqual([]);
    expect(r.erros).toEqual([
      { aba: 'A', linha: 2, mensagens: ['coluna obrigatória ausente: "UNIDADE"'] },
    ]);

    const semCabecalho = importarBasePessoas([{ nome: 'C', linhas: [['x', 'y']] }], opcoes);
    expect(semCabecalho.erros).toEqual([
      {
        aba: 'C',
        linha: 1,
        mensagens: ['cabeçalho com as colunas NOME e UNIDADE não encontrado'],
      },
    ]);
    expect(importarBasePessoas([], opcoes).erros).toEqual([
      { aba: '', linha: 1, mensagens: ['planilha sem abas'] },
    ]);
    expect(() => importarBasePessoas([], { anonimizador, empresa: ' ' })).toThrow(/empresa/);
  });

  it('NOME e UNIDADE vazios são erro da linha, citando a coluna', () => {
    const r = importarBasePessoas(
      [
        {
          nome: 'P',
          linhas: [
            ['NOME', 'UNIDADE', 'CPF'],
            [null, 'X01', '11122233396'],
            ['Beltrana Inventada', null, '11122233311'],
          ],
        },
      ],
      opcoes,
    );
    expect(r.validos).toEqual([]);
    expect(r.erros.map((e) => [e.linha, e.mensagens])).toEqual([
      [2, ['NOME vazio']],
      [3, ['UNIDADE vazia']],
    ]);
  });
});
