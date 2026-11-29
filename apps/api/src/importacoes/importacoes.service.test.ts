import { criarAnonimizador, type LinhaPessoa } from '@frota/integrations';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { ImportacoesRepositorio } from './importacoes.repositorio';
import { enviarImportacaoSchema } from './importacoes.schema';
import {
  ImportacoesService,
  PESSOAS_SEM_CHAVE,
  PLANILHA_FROTA_COM_PRIME,
  mascararTelefone,
} from './importacoes.service';
import type { PessoasRepositorio } from './pessoas.repositorio';
import type { UnidadesRepositorio } from './unidades.repositorio';

/** .xlsx sintético (dados inventados). */
export async function planilha(abas: Record<string, unknown[][]>): Promise<Buffer> {
  const livro = new ExcelJS.Workbook();
  for (const [nome, linhas] of Object.entries(abas)) livro.addWorksheet(nome).addRows(linhas);
  return Buffer.from(await livro.xlsx.writeBuffer());
}

export const RELACAO = {
  Araguaia: [
    ['PLACA', 'FILIAL', 'CONDUTOR', 'CNH', 'VALIDADE', 'TIPO FROTA', 'USO'],
    ['TST1A11', 'Sinop - Serviços', 'Pessoa Simulada', '01234567890', '10/10/2027', 'Localiza', ''],
    ['TST2B22', 'LRV - Peças', 'SEM CONDUTOR FIXO', '00000000000', 0, 'Propria', 'COLETIVO'],
    ['XX', 'Marte', 'x', '', '', 'Nave', ''],
  ],
};

const arquivo = (buffer: Buffer) => ({
  originalname: 'relacao.xlsx',
  buffer,
  size: buffer.length,
  mimetype: 'x',
});
const IMP = { id: 'i1' };
const CHAVE = 'chave-de-teste-com-32-caracteres-ok!';
const EMPRESA = '7e000000-0000-4000-8000-000000000001';

/** Base de pessoas inventada (SIMULADO): nenhum destes valores pode sair do importador. */
export const PESSOAS = {
  Pessoas: [
    ['NOME', 'UNIDADE', 'SETOR', 'CARGO', 'CPF', 'CELULAR', 'CNH', 'CATEGORIA CNH', 'SITUAÇÃO'],
    [
      'Fulana Inventada Teste',
      'X01 - SERVICOS',
      'Serviços',
      'Técnica',
      '000.000.001-91',
      '(66) 90000-0001',
      '00000000019',
      'AB',
      'Ativo',
    ],
    [
      'Beltrano Ficticio Simulado',
      'X02 PECAS',
      'Peças',
      'Vendedor',
      '000.000.002-72',
      '(66) 90000-0002',
      '00000000027',
      'B',
      'Desligado',
    ],
  ],
};
const ENTRADAS_PESSOAIS = [
  'Fulana',
  'Inventada',
  'Beltrano',
  'Ficticio',
  '00000000191',
  '000.000.001-91',
  '00000000272',
  '90000-0001',
  '6690000000',
  '00000000019',
  '00000000027',
];

describe('ImportacoesService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: ImportacoesService;
  let pessoas: Record<string, ReturnType<typeof vi.fn>>;
  let unidades: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    repo = {
      listar: vi.fn().mockResolvedValue([]),
      porId: vi.fn().mockResolvedValue(null),
      jaImportado: vi.fn().mockResolvedValue(null),
      registrar: vi.fn(async (d) => ({ ...IMP, ...d })),
      filialExiste: vi.fn(async (id: string) => id === '7a000000-0000-4000-8000-000000000001'),
      temDadosPrime: vi.fn().mockResolvedValue(false),
      aplicarRelacaoVeiculos: vi.fn().mockResolvedValue({ criados: 1, atualizados: 1, avisos: [] }),
      aplicarOrcamento: vi.fn().mockResolvedValue({ criados: 2, atualizados: 0, avisos: [] }),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    pessoas = {
      codigoEmpresa: vi.fn(async (id: string) => (id === EMPRESA ? 'amazonia' : null)),
      aplicarBasePessoas: vi.fn().mockResolvedValue({ criados: 1, atualizados: 0, avisos: [] }),
    };
    unidades = {
      aplicarUnidades: vi.fn().mockResolvedValue({
        criados: 0,
        atualizados: 1,
        avisos: [],
        alteradas: [
          {
            filialId: 'f1',
            de: { cidade: 'Não informada', uf: 'MT' },
            para: { cidade: 'Cidade Simulada', uf: 'MT' },
          },
        ],
      }),
    };
    servico = novoServico(CHAVE);
  });

  const novoServico = (chave: string | undefined) =>
    new ImportacoesService(
      repo as unknown as ImportacoesRepositorio,
      pessoas as unknown as PessoasRepositorio,
      unidades as unknown as UnidadesRepositorio,
      { registrar } as unknown as AuditoriaService,
      { PRIME_ANONIMIZACAO_CHAVE: chave },
    );

  it('base de pessoas: sem a chave (ou curta) responde 503 sem ler o arquivo', async () => {
    const dados = enviarImportacaoSchema.parse({ fonte: 'planilha_pessoas', empresaId: EMPRESA });
    for (const chave of [undefined, 'curta']) {
      const erro = await novoServico(chave)
        .enviar(arquivo(Buffer.from('nem é xlsx')), dados, 's')
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ServiceUnavailableException);
      expect((erro as Error).message).toBe(PESSOAS_SEM_CHAVE);
    }
    expect(pessoas.codigoEmpresa).not.toHaveBeenCalled();
    expect(repo.registrar).not.toHaveBeenCalled();
    expect(enviarImportacaoSchema.safeParse({ fonte: 'planilha_pessoas' }).success).toBe(false);
  });

  it('base de pessoas: nenhum dado pessoal de entrada sai na resposta, no repositório ou na auditoria', async () => {
    const r = await servico.enviar(
      { ...arquivo(await planilha(PESSOAS)), originalname: 'pessoas.xlsx' },
      enviarImportacaoSchema.parse({
        fonte: 'planilha_pessoas',
        empresaId: EMPRESA,
        aplicar: 'true',
      }),
      's',
    );
    expect(r.aplicada).toBe(true);
    expect(r.previa).toHaveLength(2);
    const p0 = r.previa[0] as Record<string, unknown>;
    expect(p0).not.toHaveProperty('chaveAnonima');
    expect(p0.telefone).toMatch(/^\+999 \d{2} \*{5}-\d{4}$/);
    expect(p0.cnh).toMatch(/^\*{7}\d{4}$/);
    expect(p0).toMatchObject({ unidade: 'X01 - SERVICOS', departamento: 'servicos', ativo: true });
    const linhas = pessoas.aplicarBasePessoas.mock.calls[0]![0] as LinhaPessoa[];
    expect(linhas[0]!.chaveAnonima).toBe(
      criarAnonimizador(CHAVE).identificador('pessoa', 'cpf:00000000191'),
    );
    const tudo = JSON.stringify([r, pessoas.aplicarBasePessoas.mock.calls, registrar.mock.calls]);
    for (const valor of ENTRADAS_PESSOAIS) expect(tudo).not.toContain(valor);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'importacao.planilha_pessoas' }),
    );
    // empresa inexistente
    await expect(
      servico.enviar(
        arquivo(await planilha(PESSOAS)),
        enviarImportacaoSchema.parse({
          fonte: 'planilha_pessoas',
          empresaId: '7e000000-0000-4000-8000-000000000999',
        }),
        's',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('mapa de unidades: .csv aceito, audita cada cidade alterada; .csv recusado nas outras fontes', async () => {
    const csv = Buffer.from(
      '\uFEFFunidade;cidade;uf\nX01 - SERVICOS;Cidade Simulada;MT\nX02;Outra;XX\n',
    );
    const r = await servico.enviar(
      { ...arquivo(csv), originalname: 'unidades.csv', mimetype: 'text/csv' },
      enviarImportacaoSchema.parse({ fonte: 'planilha_unidades', aplicar: 'true' }),
      's',
    );
    expect(r.erros).toHaveLength(1);
    expect(r.previa).toEqual([
      expect.objectContaining({ codigo: 'X01', cidade: 'Cidade Simulada', uf: 'MT' }),
    ]);
    expect(r.aplicacao).toEqual({ criados: 0, atualizados: 1, avisos: [] });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'filial.cidade_alterada',
        entidadeId: 'f1',
        dados: expect.objectContaining({ de: { cidade: 'Não informada', uf: 'MT' } }),
      }),
    );
    await expect(
      servico.enviar(
        { ...arquivo(csv), originalname: 'relacao.csv' },
        enviarImportacaoSchema.parse({ fonte: 'planilha_frota' }),
        's',
      ),
    ).rejects.toThrow('.csv só é aceito no mapa de unidades');
  });

  it('modelo sintético por fonte', async () => {
    const m = await servico.modelo('planilha_unidades');
    expect(m.nomeArquivo).toMatch(/\.csv$/);
    expect((await servico.modelo('planilha_pessoas')).nomeArquivo).toMatch(/\.xlsx$/);
  });

  it('prévia: valida, guarda erros por linha, mascara CNH e não grava', async () => {
    const r = await servico.enviar(
      arquivo(await planilha(RELACAO)),
      enviarImportacaoSchema.parse({ fonte: 'planilha_frota' }),
      'sub-1',
    );
    expect(r.aplicada).toBe(false);
    expect(r.previa).toHaveLength(2);
    expect((r.previa[0] as { condutor: { cnh: string } }).condutor.cnh).toBe('*******7890');
    expect(repo.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        situacao: 'validada',
        linhasTotal: 3,
        linhasValidas: 2,
        linhasErro: 1,
        sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
        erros: [{ linha: 4, mensagem: expect.stringContaining('[Araguaia] placa inválida') }],
      }),
      expect.any(Date),
    );
    expect(repo.aplicarRelacaoVeiculos).not.toHaveBeenCalled();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('aplicar: grava só os válidos e audita o resumo', async () => {
    const r = await servico.enviar(
      arquivo(await planilha(RELACAO)),
      enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar: 'true' }),
      'sub-1',
    );
    expect(r.aplicada).toBe(true);
    expect(repo.aplicarRelacaoVeiculos.mock.calls[0]![0]).toHaveLength(2);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'importacao.planilha_frota', origem: 'importacao' }),
    );
  });

  it('orçamento exige ano e filial existente', async () => {
    expect(enviarImportacaoSchema.safeParse({ fonte: 'planilha_orcamento' }).success).toBe(false);
    const buffer = await planilha({
      Frota: [['JANEIRO'], [null, 'ADM', 'Serviços'], ['CARTÃO'], ['Diesel', 100, 200]],
    });
    await expect(
      servico.enviar(
        arquivo(buffer),
        enviarImportacaoSchema.parse({
          fonte: 'planilha_orcamento',
          ano: '2026',
          filialId: '7a000000-0000-4000-8000-000000000009',
        }),
        's',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const r = await servico.enviar(
      arquivo(buffer),
      enviarImportacaoSchema.parse({
        fonte: 'planilha_orcamento',
        ano: '2026',
        filialId: '7a000000-0000-4000-8000-000000000001',
        aplicar: 'true',
      }),
      's',
    );
    expect(r.aplicacao).toEqual({ criados: 2, atualizados: 0, avisos: [] });
    expect(repo.aplicarOrcamento.mock.calls[0]![0]).toHaveLength(2);
  });

  it('arquivo ausente, inválido, grande ou já importado', async () => {
    const dados = enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar: 'true' });
    await expect(servico.enviar(undefined, dados, 's')).rejects.toBeInstanceOf(BadRequestException);
    await expect(servico.enviar(arquivo(Buffer.from('oi')), dados, 's')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      servico.enviar({ ...arquivo(Buffer.from('oi')), size: 10 * 1024 * 1024 }, dados, 's'),
    ).rejects.toBeInstanceOf(BadRequestException);
    repo.jaImportado!.mockResolvedValueOnce({ id: 'antiga' });
    await expect(
      servico.enviar(arquivo(await planilha(RELACAO)), dados, 's'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('sem linha válida a importação falha e nada é aplicado', async () => {
    const r = await servico.enviar(
      arquivo(await planilha({ Araguaia: [RELACAO.Araguaia[0]!, RELACAO.Araguaia[3]!] })),
      enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar: 'true' }),
      's',
    );
    expect(r.aplicada).toBe(false);
    expect(repo.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ situacao: 'falhou' }),
      expect.any(Date),
    );
  });

  it('banco com dado do Prime recusa a planilha de frota com 409 (prévia e aplicação)', async () => {
    repo.temDadosPrime!.mockResolvedValue(true);
    const buffer = await planilha(RELACAO);
    for (const aplicar of [undefined, 'true']) {
      const erro = await servico
        .enviar(
          arquivo(buffer),
          enviarImportacaoSchema.parse({ fonte: 'planilha_frota', aplicar }),
          's',
        )
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ConflictException);
      expect((erro as ConflictException).message).toBe(PLANILHA_FROTA_COM_PRIME);
    }
    expect(PLANILHA_FROTA_COM_PRIME).toMatch(/importar:prime/);
    expect(repo.registrar).not.toHaveBeenCalled();
    expect(repo.aplicarRelacaoVeiculos).not.toHaveBeenCalled();
    // o orçamento não tem placa nem pessoa: continua aceito
    const r = await servico.enviar(
      arquivo(
        await planilha({
          Frota: [['JANEIRO'], [null, 'ADM', 'Serviços'], ['CARTÃO'], ['Diesel', 100, 200]],
        }),
      ),
      enviarImportacaoSchema.parse({
        fonte: 'planilha_orcamento',
        ano: '2026',
        filialId: '7a000000-0000-4000-8000-000000000001',
      }),
      's',
    );
    expect(r.aplicada).toBe(false);
  });

  it('orçamento com P R D passa previsto e realizado; sem P R D, o campo valores decide', async () => {
    const filialId = '7a000000-0000-4000-8000-000000000001';
    const comPrd = await planilha({
      Frota: [
        ['JANEIRO'],
        [null, 'Peças', null, null, 'Serviços', null, null],
        [null, 'P', 'R', 'D', 'P', 'R', 'D'],
        ['MANUTENÇÃO'],
        ['Manutenção de veículos', null, null, null, 100, 80, 20],
        ['Manutenção predial', 5, 5, 0, 5, 5, 0],
      ],
    });
    const r = await servico.enviar(
      arquivo(comPrd),
      enviarImportacaoSchema.parse({
        fonte: 'planilha_orcamento',
        ano: '2026',
        filialId,
        aplicar: 'true',
      }),
      's',
    );
    expect(repo.aplicarOrcamento.mock.calls[0]![0]).toEqual([
      expect.objectContaining({
        area: 'servicos',
        categoria: 'manutencao_frota',
        origem: 'financeiro_local',
        previsto: 100,
        realizado: 80,
      }),
    ]);
    expect(r.importacao).toMatchObject({ competencia: new Date(Date.UTC(2026, 0, 1)) });
    const semPrd = await planilha({
      Frota: [['FEVEREIRO'], [null, 'ADM', 'Serviços'], ['CARTÃO'], ['Diesel', 100, 200]],
    });
    await servico.enviar(
      arquivo(semPrd),
      enviarImportacaoSchema.parse({
        fonte: 'planilha_orcamento',
        ano: '2026',
        filialId,
        valores: 'realizado',
        aplicar: 'true',
      }),
      's',
    );
    expect(repo.aplicarOrcamento.mock.calls[1]![0]).toEqual([
      expect.objectContaining({ area: 'adm', previsto: null, realizado: 100 }),
      expect.objectContaining({ area: 'servicos', previsto: null, realizado: 200 }),
    ]);
  });

  it('máscara do telefone fictício', () => {
    expect(mascararTelefone('99966912345678')).toBe('+999 66 *****-5678');
    expect(mascararTelefone(null)).toBeNull();
  });

  it('lista e detalhe com 404', async () => {
    expect(await servico.listar({ limite: 10, offset: 0 })).toEqual([]);
    await expect(servico.detalhe('x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
