import { describe, expect, it } from 'vitest';
import {
  FONTES_IMPORTACAO,
  lerDataBr,
  lerFonte,
  listarFontesImportacao,
  obterPreviaImportacao,
  validarOrcamento,
  validarRelacaoVeiculos,
  type LinhaRelacaoVeiculos,
} from './importacoes';

const HOJE = new Date('2026-11-28T14:05:00-04:00');
const linha = (p: Partial<LinhaRelacaoVeiculos>): LinhaRelacaoVeiculos => ({
  PLACA: 'QBX4F21',
  FILIAL: 'Sinop',
  CONDUTOR: 'Fulano',
  CNH: '12345678901',
  VALIDADE: '01/01/2030',
  'TIPO FROTA': 'LOCALIZA',
  USO: 'INDIVIDUAL',
  ...p,
});

describe('fontes de importação (mock)', () => {
  it('lista as 6 fontes, com a relação de veículos e o orçamento', async () => {
    const fontes = await listarFontesImportacao();
    expect(fontes.map((f) => f.id)).toEqual([...FONTES_IMPORTACAO]);
    expect(fontes.find((f) => f.id === 'veiculos')?.descricao).toContain('.xlsx');
  });

  it('lê a fonte da URL e cai no rastreador', () => {
    expect(lerFonte('veiculos')).toBe('veiculos');
    expect(lerFonte('xpto')).toBe('rastreador');
    expect(lerFonte(undefined)).toBe('rastreador');
  });

  it('rastreador alterna o mapa Mobi7/SigaSul e mostra só os erros', async () => {
    const mobi7 = await obterPreviaImportacao('rastreador');
    expect(mobi7.layout).toBe('mobi7');
    expect(mobi7.mapeamento[0]!.coluna).toBe('PLACA');
    expect(mobi7.contadores).toEqual({ validas: 312, comErro: 4, duplicadas: 0 });
    expect(mobi7.erros).toHaveLength(mobi7.contadores.comErro);
    const siga = await obterPreviaImportacao('rastreador', 'sigasul');
    expect(siga.mapeamento[0]!.coluna).toBe('Veiculo');
    expect(siga.erros).toHaveLength(siga.contadores.comErro);
  });

  it('cada fonte soma válidas + erro + duplicadas = total de linhas', async () => {
    for (const f of FONTES_IMPORTACAO) {
      const p = await obterPreviaImportacao(f);
      const c = p.contadores;
      expect(c.validas + c.comErro + c.duplicadas, f).toBe(p.totalLinhas);
      expect(p.erros, f).toHaveLength(c.comErro);
    }
  });

  it('relação de veículos: colunas da planilha e CNH mascarada no erro', async () => {
    const p = await obterPreviaImportacao('veiculos');
    expect(p.mapeamento.map((m) => m.coluna)).toEqual([
      'PLACA',
      'FILIAL',
      'CONDUTOR',
      'CNH',
      'VALIDADE',
      'TIPO FROTA',
      'USO',
    ]);
    const vencida = p.erros.find((e) => e.mensagem.includes('vencida'))!;
    expect(vencida.mensagem).not.toContain('44107265517');
    expect(p.contadores.duplicadas).toBe(1);
  });
});

describe('validação da relação de veículos', () => {
  const filiais = ['Sinop', 'Cuiabá'];

  it('aceita linha boa, uso coletivo sem condutor e filial sem acento', () => {
    const r = validarRelacaoVeiculos(
      [
        linha({}),
        linha({
          PLACA: 'RAA8B13',
          FILIAL: 'cuiaba',
          CONDUTOR: 'SEM CONDUTOR FIXO',
          CNH: '',
          VALIDADE: '',
          USO: 'USO COLETIVO',
        }),
        linha({}),
      ],
      filiais,
      HOJE,
    );
    expect(r).toEqual({ validas: 2, comErro: 0, duplicadas: 1, erros: [] });
  });

  it('aponta a linha da planilha (cabeçalho é a 1) e o primeiro problema', () => {
    const r = validarRelacaoVeiculos(
      [
        linha({ PLACA: 'X1' }),
        linha({ FILIAL: 'Marte' }),
        linha({ CONDUTOR: '' }),
        linha({ CNH: '123' }),
        linha({ VALIDADE: '31/02/2028' }),
        linha({ VALIDADE: '01/11/2026' }),
        linha({ 'TIPO FROTA': 'OUTRA' }),
        linha({ USO: 'TALVEZ' }),
      ],
      filiais,
      HOJE,
    );
    expect(r.validas).toBe(0);
    expect(r.erros.map((e) => [e.linha, e.mensagem])).toEqual([
      [2, 'Placa inválida'],
      [3, 'Filial "Marte" não existe no cadastro'],
      [4, 'Uso individual sem condutor'],
      [5, 'CNH deve ter 11 dígitos'],
      [6, 'Validade da CNH inválida'],
      [7, expect.stringMatching(/^CNH .+ vencida em 01\/11\/2026$/)],
      [8, 'Tipo de frota "OUTRA" desconhecido'],
      [9, 'Uso deve ser INDIVIDUAL ou USO COLETIVO'],
    ]);
    expect(r.erros[5]!.mensagem).not.toContain('12345678901');
  });

  it('lê datas dd/mm/aaaa e recusa as impossíveis', () => {
    expect(lerDataBr('28/11/2026')?.toISOString()).toBe('2026-11-29T03:59:59.000Z');
    expect(lerDataBr('31/04/2026')).toBeNull();
    expect(lerDataBr('2026-11-28')).toBeNull();
  });
});

describe('validação do orçamento', () => {
  it('valida área, conta, mês e valor; ignora repetidas', () => {
    const r = validarOrcamento([
      { ÁREA: 'ADM', CONTA: 'COMBUSTÍVEL', MÊS: '11/2026', PREVISTO: '2.400,00' },
      { ÁREA: 'ADM', CONTA: 'COMBUSTÍVEL', MÊS: '11/2026', PREVISTO: '2.400,00' },
      { ÁREA: 'Logística', CONTA: 'LOCAÇÃO', MÊS: '11/2026', PREVISTO: '1,00' },
      { ÁREA: 'ADM', CONTA: 'LOCAÇÃO', MÊS: '13/2026', PREVISTO: '1,00' },
      { ÁREA: 'ADM', CONTA: 'LOCAÇÃO', MÊS: '11/2026', PREVISTO: '-5,00' },
      { ÁREA: 'ADM', CONTA: 'LOCAÇÃO', MÊS: '11/2026', PREVISTO: 'abc' },
    ]);
    expect(r.validas).toBe(1);
    expect(r.duplicadas).toBe(1);
    expect(r.erros.map((e) => e.mensagem)).toEqual([
      'Área "Logística" não existe no orçamento',
      'Mês deve ser mm/aaaa',
      'Valor previsto negativo',
      'Valor previsto inválido',
    ]);
  });
});
