import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AGORA,
  apiFalsa,
  CONDUTOR_ID,
  semana,
  VEICULO2_ID,
  VEICULO_ID,
  veiculo,
  veiculo2,
} from './__fixtures__/campo';
import { ApiError } from './api';
import {
  carregarContextoCampo,
  condutorDaSessao,
  destinoDaPagina,
  horaCuiaba,
  linkWhatsappAgente,
  opcoesVeiculos,
  primeiroNome,
  veiculoDaPessoa,
  type ContextoCampo,
} from './contexto';

const dois = apiFalsa({
  veiculosDoCondutor: async () => [veiculo, veiculo2],
  semana: async (id: string) => [semana(id === VEICULO2_ID ? 'bloqueado' : 'pendente', id)],
});

describe('carregarContextoCampo', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('monta pessoa, filial, departamento e o primeiro veículo', async () => {
    const ctx = await carregarContextoCampo({ api: apiFalsa(), agora: AGORA, env: {} });
    expect(ctx).toMatchObject({
      tipo: 'ok',
      condutorId: CONDUTOR_ID,
      primeiroNome: 'Ana',
      filial: 'Cidade Teste',
      departamento: 'Serviços',
      veiculoAtual: { id: VEICULO_ID },
      situacaoChecklist: { status: 'pendente' },
    });
  });

  it('usa o veículo do cookie só se for da pessoa', async () => {
    const ok = await carregarContextoCampo({ api: dois, veiculoCookie: VEICULO2_ID, agora: AGORA });
    expect(ok.tipo === 'ok' && ok.veiculoAtual?.id).toBe(VEICULO2_ID);
    expect(ok.tipo === 'ok' && ok.situacaoChecklist?.status).toBe('bloqueado');
    const alheio = await carregarContextoCampo({ api: dois, veiculoCookie: 'outro', agora: AGORA });
    expect(alheio.tipo === 'ok' && alheio.veiculoAtual?.id).toBe(VEICULO_ID);
  });

  it('sem condutor_id na sessão: sem cadastro (ou o da sessão simulada)', async () => {
    const semPessoa = apiFalsa({ me: async () => ({ condutorId: null }) });
    expect((await carregarContextoCampo({ api: semPessoa, env: {} })).tipo).toBe('sem_cadastro');
    expect(
      await condutorDaSessao(semPessoa, { SESSAO_SIMULADA: '1', SESSAO_SIMULADA_CONDUTOR_ID: 'x' }),
    ).toBe('x');
    expect(await condutorDaSessao(semPessoa, { NODE_ENV: 'production' })).toBeNull();
  });

  it('sem veículo: veiculoAtual null; falha da situação não derruba o contexto', async () => {
    const vazio = apiFalsa({ veiculosDoCondutor: async () => [] });
    const ctx = await carregarContextoCampo({ api: vazio, env: {} });
    expect(ctx.tipo === 'ok' && ctx.veiculoAtual).toBeNull();
    const semSituacao = apiFalsa({
      semana: async () => {
        throw new Error('x');
      },
    });
    const c2 = await carregarContextoCampo({ api: semSituacao, env: {} });
    expect(c2.tipo === 'ok' && c2.situacaoChecklist).toBeNull();
  });

  it('erros da API viram estados', async () => {
    const falha = (e: unknown) =>
      carregarContextoCampo({
        api: apiFalsa({
          condutor: async () => {
            throw e;
          },
        }),
        env: {},
      });
    expect((await falha(new ApiError(401, 'x'))).tipo).toBe('sem_sessao');
    expect((await falha(new ApiError(403, 'x'))).tipo).toBe('proibido');
    expect((await falha(new ApiError(404, 'x'))).tipo).toBe('sem_cadastro');
    expect(await falha(new ApiError(500, 'caiu'))).toEqual({ tipo: 'erro', mensagem: 'caiu' });
    expect((await falha(new Error('x'))).tipo).toBe('erro');
  });
});

describe('ajudantes do contexto', () => {
  it('redirects da página', async () => {
    const travado = await carregarContextoCampo({ api: dois, veiculoCookie: VEICULO2_ID });
    expect(destinoDaPagina({ tipo: 'sem_sessao' }, false)).toBe('/login');
    expect(destinoDaPagina(travado, true)).toBe('/campo');
    expect(destinoDaPagina(travado, false)).toBeNull();
    expect(destinoDaPagina({ tipo: 'sem_cadastro' }, true)).toBeNull();
  });

  it('opções do vSwitch e veículo da pessoa', async () => {
    const ctx = await carregarContextoCampo({ api: dois });
    expect(ctx.tipo === 'ok' && opcoesVeiculos(ctx.veiculos).map((o) => o.rotulo)).toEqual([
      'TST-1A23 · Picape Teste',
      'TST-4B56 · Sedan Teste · bloqueado',
    ]);
    expect(veiculoDaPessoa(ctx, VEICULO2_ID)).toBe(VEICULO2_ID);
    expect(veiculoDaPessoa(ctx, 'outro')).toBeNull();
    expect(veiculoDaPessoa(ctx, 1)).toBeNull();
    expect(veiculoDaPessoa({ tipo: 'sem_sessao' } as ContextoCampo, VEICULO_ID)).toBeNull();
  });

  it('WhatsApp, hora de Cuiabá e primeiro nome', () => {
    expect(linkWhatsappAgente({ WHATSAPP_AGENTE_NUMERO: '+55 (65) 99999-0000' })).toBe(
      'https://wa.me/5565999990000',
    );
    expect(linkWhatsappAgente({})).toBeNull();
    expect(horaCuiaba(AGORA)).toBe('10:00');
    expect(primeiroNome('  Ana Teste ')).toBe('Ana');
  });
});
