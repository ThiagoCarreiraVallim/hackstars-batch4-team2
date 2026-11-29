import { describe, expect, it } from 'vitest';
import {
  TAMANHO_MAXIMO,
  UFS,
  extensoesAceitas,
  lerCidadeFilial,
  lerEnvio,
  montarMultipart,
  podeEditarMapa,
  podeImportar,
} from './formulario';

const FILIAL = '22222222-2222-4222-8222-222222222222';
const EMPRESA = '33333333-3333-4333-8333-333333333333';

function form(campos: Record<string, string | File>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}
const xlsx = (nome = 'a.xlsx', tamanho = 3) => new File([new Uint8Array(tamanho)], nome);

describe('permissões', () => {
  it('importa com veiculos:editar ou integracoes:gerir; mapa só com veiculos:editar', () => {
    expect(podeImportar({ roles: ['gestao_frota'] })).toBe(true);
    expect(podeImportar({ scopes: ['integracoes:gerir'] })).toBe(true);
    expect(podeImportar({ roles: ['admin_ti'] })).toBe(false);
    expect(podeImportar({ roles: ['diretoria'] })).toBe(false);
    expect(podeImportar(null)).toBe(false);
    expect(podeEditarMapa({ roles: ['gestao_frota'] })).toBe(true);
    expect(podeEditarMapa({ scopes: ['integracoes:gerir'] })).toBe(false);
  });
});

describe('lerEnvio', () => {
  it('frota: só arquivo e fonte', () => {
    const r = lerEnvio(form({ fonte: 'planilha_frota', arquivo: xlsx() }));
    expect(r).toMatchObject({ ok: true, dados: { fonte: 'planilha_frota' } });
  });

  it('recusa fonte, arquivo ausente, vazio, grande ou com extensão errada', () => {
    expect(lerEnvio(form({ fonte: 'prime', arquivo: xlsx() }))).toEqual({
      ok: false,
      mensagem: 'Escolha o tipo de arquivo.',
    });
    expect(lerEnvio(form({ fonte: 'planilha_frota' }))).toMatchObject({
      mensagem: 'Escolha o arquivo.',
    });
    expect(lerEnvio(form({ fonte: 'planilha_frota', arquivo: xlsx('a.xlsx', 0) }))).toMatchObject({
      mensagem: 'Escolha o arquivo.',
    });
    expect(
      lerEnvio(form({ fonte: 'planilha_frota', arquivo: xlsx('a.xlsx', TAMANHO_MAXIMO + 1) })),
    ).toMatchObject({ mensagem: 'Arquivo acima de 5 MB.' });
    expect(lerEnvio(form({ fonte: 'planilha_frota', arquivo: xlsx('a.csv') }))).toMatchObject({
      mensagem: 'Envie uma planilha .xlsx.',
    });
    expect(lerEnvio(form({ fonte: 'planilha_unidades', arquivo: xlsx('a.txt') }))).toMatchObject({
      mensagem: 'Envie um arquivo .xlsx ou .csv.',
    });
  });

  it('.csv só no mapa de unidades', () => {
    expect(extensoesAceitas('planilha_unidades')).toEqual(['.xlsx', '.csv']);
    expect(lerEnvio(form({ fonte: 'planilha_unidades', arquivo: xlsx('MAPA.CSV') })).ok).toBe(true);
  });

  it('orçamento: ano, filial e valores (padrão previsto)', () => {
    const ok = lerEnvio(
      form({ fonte: 'planilha_orcamento', arquivo: xlsx(), ano: '2026', filial_id: FILIAL }),
    );
    expect(ok).toMatchObject({
      ok: true,
      dados: { ano: 2026, filialId: FILIAL, valores: 'previsto' },
    });
    const realizado = lerEnvio(
      form({
        fonte: 'planilha_orcamento',
        arquivo: xlsx(),
        ano: '2026',
        filial_id: FILIAL,
        valores: 'realizado',
      }),
    );
    expect(realizado).toMatchObject({ dados: { valores: 'realizado' } });
    expect(
      lerEnvio(form({ fonte: 'planilha_orcamento', arquivo: xlsx(), filial_id: FILIAL })),
    ).toMatchObject({ ok: false, mensagem: 'Informe o ano.' });
    expect(
      lerEnvio(
        form({ fonte: 'planilha_orcamento', arquivo: xlsx(), ano: '1999', filial_id: FILIAL }),
      ),
    ).toMatchObject({ mensagem: 'Ano entre 2020 e 2100.' });
    expect(
      lerEnvio(form({ fonte: 'planilha_orcamento', arquivo: xlsx(), ano: '2026' })),
    ).toMatchObject({ mensagem: 'Escolha a filial.' });
    expect(
      lerEnvio(
        form({
          fonte: 'planilha_orcamento',
          arquivo: xlsx(),
          ano: '2026',
          filial_id: FILIAL,
          valores: 'diferenca',
        }),
      ),
    ).toMatchObject({ ok: false });
  });

  it('pessoas: empresa obrigatória', () => {
    expect(lerEnvio(form({ fonte: 'planilha_pessoas', arquivo: xlsx() }))).toEqual({
      ok: false,
      mensagem: 'Escolha a empresa.',
    });
    expect(
      lerEnvio(form({ fonte: 'planilha_pessoas', arquivo: xlsx(), empresa_id: EMPRESA })),
    ).toMatchObject({ ok: true, dados: { empresaId: EMPRESA } });
  });
});

describe('montarMultipart', () => {
  it('campos em snake_case e aplicar', () => {
    const arquivo = xlsx('b.xlsx');
    const f = montarMultipart(
      { arquivo, fonte: 'planilha_orcamento', ano: 2026, filialId: FILIAL, valores: 'realizado' },
      true,
    );
    expect((f.get('arquivo') as File).name).toBe('b.xlsx');
    expect(Object.fromEntries([...f.entries()].filter(([k]) => k !== 'arquivo'))).toEqual({
      fonte: 'planilha_orcamento',
      aplicar: 'true',
      ano: '2026',
      filial_id: FILIAL,
      valores: 'realizado',
    });
    const p = montarMultipart({ arquivo, fonte: 'planilha_pessoas', empresaId: EMPRESA }, false);
    expect(p.get('empresa_id')).toBe(EMPRESA);
    expect(p.get('aplicar')).toBe('false');
    expect(p.has('ano')).toBe(false);
  });
});

describe('lerCidadeFilial', () => {
  it('valida id, cidade e UF (27 siglas, sem caixa)', () => {
    expect(UFS).toHaveLength(27);
    expect(lerCidadeFilial(form({ id: FILIAL, cidade: ' Cidade Teste ', uf: 'pa' }))).toEqual({
      ok: true,
      dados: { id: FILIAL, cidade: 'Cidade Teste', uf: 'PA' },
    });
    expect(lerCidadeFilial(form({ id: 'x', cidade: 'C', uf: 'MT' }))).toMatchObject({
      mensagem: 'Filial inválida.',
    });
    expect(lerCidadeFilial(form({ id: FILIAL, cidade: ' ', uf: 'MT' }))).toMatchObject({
      mensagem: 'Informe a cidade.',
    });
    expect(lerCidadeFilial(form({ id: FILIAL, cidade: 'C'.repeat(81), uf: 'MT' }))).toMatchObject({
      mensagem: 'Cidade com até 80 caracteres.',
    });
    expect(lerCidadeFilial(form({ id: FILIAL, cidade: 'C', uf: 'XX' }))).toMatchObject({
      mensagem: 'Escolha a UF.',
    });
    expect(lerCidadeFilial(form({ id: FILIAL, cidade: 'C' }))).toMatchObject({ ok: false });
  });
});
