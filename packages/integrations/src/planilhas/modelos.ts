// Modelos sintéticos para o "Baixar modelo" da tela de importação e a tabela de colunas
// esperadas por fonte. Tudo inventado e marcado como SIMULADO (nenhum dado real do cliente).
// Cada modelo, lido de volta pelo importador correspondente, dá 0 erros (há teste).
import ExcelJS from 'exceljs';

export type FonteModelo =
  'planilha_frota' | 'planilha_orcamento' | 'planilha_pessoas' | 'planilha_unidades';

export const COLUNAS_ESPERADAS: Record<
  FonteModelo,
  { arquivo: string; obrigatorias: string[]; opcionais: string[]; desconhecida: string }
> = {
  planilha_frota: {
    arquivo:
      '.xlsx, uma aba por empresa (nome da aba = empresa), cabeçalho nas 15 primeiras linhas',
    obrigatorias: [
      'PLACA',
      'FILIAL ("Cidade - Departamento", "(SINISTRADO)" opcional)',
      'TIPO FROTA',
    ],
    opcionais: ['CONDUTOR/MOTORISTA', 'CNH', 'VALIDADE (CNH)', 'USO', 'MARCA', 'MODELO', 'ANO'],
    desconhecida: 'ignorada com aviso "coluna ignorada"',
  },
  planilha_orcamento: {
    arquivo: '.xlsx, blocos por mês',
    obrigatorias: [
      'mês',
      'linha de áreas (ADM, Corporativo, Negócios Digitais, Máquinas, Peças, Serviços)',
      'seções CARTÃO / Outros abastecimentos / LOCADORAS / MANUTENÇÃO',
    ],
    opcionais: ['linha P R D (P = previsto, R = realizado)'],
    desconhecida: 'aviso "coluna ignorada" (área) ou "linha ignorada" (rótulo)',
  },
  planilha_pessoas: {
    arquivo: '.xlsx, 1ª aba com cabeçalho nas 15 primeiras linhas',
    obrigatorias: ['NOME', 'UNIDADE'],
    opcionais: [
      'SETOR',
      'CARGO',
      'CATEGORIA CNH',
      'VALIDADE CNH',
      'SITUAÇÃO/ATIVO',
      'CELULAR',
      'CPF',
      'MATRÍCULA/REGISTRO',
      'CNH',
    ],
    desconhecida: 'descartada (nunca lida nem gravada) com aviso "coluna ignorada"',
  },
  planilha_unidades: {
    arquivo: '.csv com ";" UTF-8 (com ou sem BOM) ou .xlsx',
    obrigatorias: ['unidade', 'cidade', 'uf'],
    opcionais: [],
    desconhecida: 'aviso "coluna ignorada"',
  },
};

const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type Linha = (string | number | Date | null)[];

const dia = (a: number, m: number, d: number) => new Date(Date.UTC(a, m - 1, d));

const MODELOS_XLSX: Record<
  Exclude<FonteModelo, 'planilha_unidades'>,
  { nomeArquivo: string; abas: { nome: string; linhas: Linha[] }[] }
> = {
  planilha_frota: {
    nomeArquivo: 'modelo-relacao-veiculos.xlsx',
    abas: [
      {
        nome: 'Amazônia',
        linhas: [
          ['RELAÇÃO DE VEÍCULOS (MODELO SIMULADO)'],
          [],
          [
            'PLACA',
            'FILIAL',
            'CONDUTOR',
            'CNH',
            'VALIDADE',
            'TIPO FROTA',
            'USO',
            'MARCA',
            'MODELO',
            'ANO',
          ],
          [
            'TST1A11',
            'Sorriso - Serviços',
            'Condutor Simulado Um',
            '00000000191',
            dia(2027, 3, 15),
            'Própria',
            null,
            'Marca Simulada',
            'Modelo Simulado',
            2024,
          ],
          [
            'TST2B22',
            'Sinop - Peças',
            'SEM CONDUTOR FIXO',
            null,
            null,
            'Localiza',
            'USO COLETIVO',
            null,
            null,
            null,
          ],
        ],
      },
    ],
  },
  planilha_orcamento: {
    nomeArquivo: 'modelo-custo-operacional.xlsx',
    abas: [
      {
        nome: 'Custo operacional',
        linhas: [
          ['CUSTO OPERACIONAL (MODELO SIMULADO)'],
          ['JANEIRO'],
          [
            null,
            'ADM',
            null,
            null,
            'Corporativo',
            null,
            null,
            'Negócios Digitais',
            null,
            null,
            'Máquinas',
            null,
            null,
            'Peças',
            null,
            null,
            'Serviços',
            null,
            null,
          ],
          [
            null,
            'P',
            'R',
            'D',
            'P',
            'R',
            'D',
            'P',
            'R',
            'D',
            'P',
            'R',
            'D',
            'P',
            'R',
            'D',
            'P',
            'R',
            'D',
          ],
          ['COMBUSTÍVEL'],
          ['CARTÃO (Gestão Frota preenche)'],
          [
            'Gasolina',
            100,
            90,
            10,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            200,
            210,
            -10,
          ],
          ['Diesel', null, null, null, null, null, null, null, null, null, 300, 280, 20],
          ['Outros abastecimentos (Financeiro local preenche)'],
          [
            'Etanol',
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            50,
            40,
            10,
          ],
          ['LOCAÇÃO'],
          ['LOCADORAS CONTRATOS (Gestão Frota preenche)'],
          [
            'Automóvel',
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            1800,
            1800,
            0,
          ],
          [
            'Manutenções/Multas (Localiza)',
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            70,
            85,
            -15,
          ],
          ['Rastreadores', null, null, null, 9, 9, 0],
          ['MANUTENÇÃO'],
          [
            'Manutenção de veículos',
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            400,
            520,
            -120,
          ],
          ['Manutenção predial', 10, 10, 0],
        ],
      },
    ],
  },
  planilha_pessoas: {
    nomeArquivo: 'modelo-base-pessoas.xlsx',
    abas: [
      {
        nome: 'Pessoas',
        linhas: [
          ['BASE DE PESSOAS (MODELO SIMULADO)'],
          [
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
          ],
          [
            'Pessoa Simulada Um',
            'X01 - SERVIÇOS',
            'Serviços',
            'Técnico de campo',
            'AB',
            dia(2027, 6, 30),
            'Ativo',
            '(00) 90000-0001',
            '000.000.001-91',
            'SIM-0001',
            '00000000191',
          ],
          [
            'Pessoa Simulada Dois',
            'X02 - PEÇAS',
            'Peças',
            'Vendedor',
            'B',
            dia(2026, 12, 31),
            'Inativo',
            null,
            null,
            'SIM-0002',
            null,
          ],
        ],
      },
    ],
  },
};

async function escreverXlsx(abas: { nome: string; linhas: Linha[] }[]): Promise<Uint8Array> {
  const livro = new ExcelJS.Workbook();
  for (const aba of abas) {
    const planilha = livro.addWorksheet(aba.nome);
    aba.linhas.forEach((linha, i) => {
      linha.forEach((valor, j) => {
        if (valor !== null) planilha.getCell(i + 1, j + 1).value = valor;
      });
    });
  }
  return new Uint8Array(await livro.xlsx.writeBuffer());
}

/** Arquivo modelo da fonte: .xlsx (exceljs) ou, no mapa de unidades, CSV `;` UTF-8 com BOM. */
export async function gerarModeloPlanilha(
  fonte: FonteModelo,
): Promise<{ nomeArquivo: string; tipo: string; conteudo: Uint8Array }> {
  if (fonte === 'planilha_unidades') {
    const csv =
      '\uFEFFunidade;cidade;uf\r\nX01 - SERVIÇOS;Cidade Simulada;MT\r\nX02 - PEÇAS;Outra Cidade Simulada;MT\r\n';
    return {
      nomeArquivo: 'modelo-mapa-unidades.csv',
      tipo: 'text/csv; charset=utf-8',
      conteudo: new TextEncoder().encode(csv),
    };
  }
  const modelo = MODELOS_XLSX[fonte];
  return {
    nomeArquivo: modelo.nomeArquivo,
    tipo: MIME_XLSX,
    conteudo: await escreverXlsx(modelo.abas),
  };
}
