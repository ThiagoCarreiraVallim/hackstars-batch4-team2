import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  obterSessao: vi.fn(),
  enviar: vi.fn(),
  atualizarFilial: vi.fn(),
  revalidatePath: vi.fn(),
  token: vi.fn(),
}));

vi.mock('./sessao', () => ({ obterSessao: mocks.obterSessao }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('./importacao-api/cliente', () => ({
  obterImportacaoApi: (contexto: string) => {
    mocks.token(contexto);
    return { enviar: mocks.enviar, atualizarFilial: mocks.atualizarFilial };
  },
}));

const { aplicarImportacao, salvarCidadeFilial, validarImportacao } =
  await import('./acoes-importacao');
const { ApiError } = await import('./importacao-api/api');
const { resultadoPessoas, filial } = await import('./importacao-api/__fixtures__/respostas');

const EMPRESA = '33333333-3333-4333-8333-333333333333';
const FILIAL = '22222222-2222-4222-8222-222222222222';

function form(campos: Record<string, string | File>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}
const pessoas = () =>
  form({
    fonte: 'planilha_pessoas',
    arquivo: new File(['conteudo'], 'base.xlsx'),
    empresa_id: EMPRESA,
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.obterSessao.mockResolvedValue({ roles: ['gestao_frota'] });
});

describe('validarImportacao / aplicarImportacao', () => {
  it('recusa sem permissão e não chama a API', async () => {
    mocks.obterSessao.mockResolvedValue({ roles: ['diretoria'] });
    expect(await validarImportacao(pessoas())).toEqual({
      ok: false,
      mensagem: 'Seu perfil não importa arquivos.',
    });
    mocks.obterSessao.mockResolvedValue(null);
    expect(await aplicarImportacao(pessoas())).toMatchObject({ ok: false });
    expect(mocks.enviar).not.toHaveBeenCalled();
  });

  it('valida os campos antes de chamar a API', async () => {
    const r = await validarImportacao(form({ fonte: 'planilha_pessoas' }));
    expect(r).toEqual({ ok: false, mensagem: 'Escolha o arquivo.' });
    expect(mocks.enviar).not.toHaveBeenCalled();
  });

  it('repassa o multipart (arquivo e campos) com aplicar=false pelo cliente com token', async () => {
    mocks.enviar.mockResolvedValue(resultadoPessoas);
    const r = await validarImportacao(pessoas());
    expect(r).toEqual({ ok: true, resultado: resultadoPessoas });
    expect(mocks.token).toHaveBeenCalledWith('acao');
    const enviado = mocks.enviar.mock.calls[0]![0] as FormData;
    expect(enviado.get('fonte')).toBe('planilha_pessoas');
    expect(enviado.get('empresa_id')).toBe(EMPRESA);
    expect(enviado.get('aplicar')).toBe('false');
    expect(await (enviado.get('arquivo') as File).text()).toBe('conteudo');
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it('aplicar manda aplicar=true e revalida a página; só integracoes:gerir também pode', async () => {
    mocks.obterSessao.mockResolvedValue({ scopes: ['integracoes:gerir'] });
    mocks.enviar.mockResolvedValue({ ...resultadoPessoas, aplicada: true });
    const r = await aplicarImportacao(pessoas());
    expect(r.ok).toBe(true);
    expect((mocks.enviar.mock.calls[0]![0] as FormData).get('aplicar')).toBe('true');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/importacao');
  });

  it('mostra a mensagem da API (ex. 503 da chave) e esconde erro inesperado', async () => {
    const msg =
      'Importação de pessoas desligada: configure a chave de pseudonimização no servidor.';
    mocks.enviar.mockRejectedValueOnce(new ApiError(503, msg));
    expect(await validarImportacao(pessoas())).toEqual({ ok: false, mensagem: msg });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.enviar.mockRejectedValueOnce(new Error('bug interno'));
    const r = await aplicarImportacao(pessoas());
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain('bug interno');
  });
});

describe('salvarCidadeFilial', () => {
  const dados = () => form({ id: FILIAL, cidade: 'Cidade Teste', uf: 'pa' });

  it('só com veiculos:editar', async () => {
    mocks.obterSessao.mockResolvedValue({ scopes: ['integracoes:gerir'] });
    expect(await salvarCidadeFilial(dados())).toMatchObject({ ok: false });
    expect(mocks.atualizarFilial).not.toHaveBeenCalled();
  });

  it('valida e salva cidade e UF', async () => {
    expect(await salvarCidadeFilial(form({ id: FILIAL, cidade: '', uf: 'MT' }))).toEqual({
      ok: false,
      mensagem: 'Informe a cidade.',
    });
    mocks.atualizarFilial.mockResolvedValue({ ...filial, cidade: 'Cidade Teste', uf: 'PA' });
    const r = await salvarCidadeFilial(dados());
    expect(r).toMatchObject({ ok: true, resultado: { uf: 'PA' } });
    expect(mocks.atualizarFilial).toHaveBeenCalledWith(FILIAL, {
      cidade: 'Cidade Teste',
      uf: 'PA',
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/importacao');
  });

  it('erro da API vira mensagem', async () => {
    mocks.atualizarFilial.mockRejectedValue(new ApiError(404, 'Filial não encontrada.'));
    expect(await salvarCidadeFilial(dados())).toEqual({
      ok: false,
      mensagem: 'Filial não encontrada.',
    });
  });
});
