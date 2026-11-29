import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONDUTOR, MODELO, VEICULO } from './__fixtures__/modelo';
import { VALIDACAO_53 } from './__fixtures__/validacao';
import { ApiError, type ChecklistCampoApi } from './api';
import { consultarValidacao, escolherKm, lerEnvio, processarEnvio, refazerFoto } from './envio';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const CONDUTORA = { roles: ['condutor'] as const };
const GESTAO_DIRETORIA = { roles: ['diretoria'] as const };

function form(over: Record<string, unknown> = {}, arquivos?: [string, string][]) {
  const fotos =
    arquivos ?? MODELO.fotos.map((f) => [f.posicao, `img-${f.posicao}`] as [string, string]);
  const dados = {
    id: '11111111-1111-4111-8111-111111111111',
    veiculo_id: VEICULO.id,
    km: 18_300,
    respostas: [
      { item: 'luz_alerta', valor: 'sim' },
      { item: 'pneus_bom_estado', valor: 'nao' },
    ],
    itens_nok: ['buzina'],
    realizado_em: '2026-11-25T14:00:00.000Z',
    fotos: fotos.map(([posicao, conteudo]) => ({
      posicao,
      sha256: hash(conteudo),
      mimetype: 'image/jpeg',
      capturada_em: '2026-11-25T13:59:00.000Z',
      latitude: -11.8,
      longitude: -55.5,
    })),
    ...over,
  };
  const f = new FormData();
  f.set('dados', JSON.stringify(dados));
  for (const [p, conteudo] of fotos)
    f.append('foto', new Blob([conteudo], { type: 'image/jpeg' }), `${p}.jpg`);
  return f;
}

let criarChecklist: ReturnType<typeof vi.fn>;
let api: ChecklistCampoApi;
beforeEach(() => {
  criarChecklist = vi.fn().mockResolvedValue({
    id: 'ck',
    km: 18_300,
    liberacao: null,
    chamadosAbertos: [{ id: 'ch', categoria: 'Pneu', protocolo: null }],
    fotos: [],
  });
  api = {
    me: vi.fn().mockResolvedValue({ condutorId: CONDUTOR, nome: null }),
    veiculo: vi.fn().mockResolvedValue(VEICULO),
    modeloVigente: vi.fn().mockResolvedValue(MODELO),
    criarChecklist,
    validacao: vi.fn(),
    enviarFoto: vi.fn().mockResolvedValue({ id: 'f', posicao: 'traseira' }),
    corrigirKm: vi.fn().mockResolvedValue({ id: 'ck', km: 1, fonte: 'ia' }),
  } as unknown as ChecklistCampoApi;
});

const AGORA = new Date('2026-11-25T14:01:00Z');

describe('lerEnvio', () => {
  it('valida com zod e confere o SHA-256 de cada foto', async () => {
    const ok = await lerEnvio(form());
    expect(ok.ok && ok.fotos.map((f) => f.meta.posicao)).toEqual([
      'frente',
      'traseira',
      'painel_hodometro',
    ]);
    const ruim = form({}, [['frente', 'a']]);
    ruim.set('foto', new Blob(['adulterada'], { type: 'image/jpeg' }));
    expect(await lerEnvio(ruim)).toEqual({
      ok: false,
      erros: [{ campo: 'foto_frente', mensagem: 'A foto chegou diferente. Tire de novo.' }],
    });
  });

  it('recusa JSON inválido, mimetype fora da lista, sha256 malformado e contagem errada', async () => {
    const semDados = new FormData();
    expect((await lerEnvio(semDados)).ok).toBe(false);
    const gif = form();
    const d = JSON.parse(String(gif.get('dados')));
    d.fotos[0].mimetype = 'image/gif';
    d.fotos[1].sha256 = 'xyz';
    gif.set('dados', JSON.stringify(d));
    const r = await lerEnvio(gif);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erros.map((e) => e.campo)).toEqual(['fotos.0.mimetype', 'fotos.1.sha256']);
    const faltaArquivo = form();
    faltaArquivo.delete('foto');
    expect(await lerEnvio(faltaArquivo)).toMatchObject({ ok: false, erros: [{ campo: 'fotos' }] });
  });
});

describe('processarEnvio', () => {
  it('monta o corpo da API com base64, condutor do /me e Idempotency-Key do rascunho', async () => {
    const r = await processarEnvio(form(), { sessao: CONDUTORA as never, api, agora: AGORA });
    expect(r).toEqual({
      ok: true,
      id: 'ck',
      liberacao: null,
      chamados_abertos: [{ id: 'ch', categoria: 'Pneu', protocolo: null }],
      em_aprovacao: null,
    });
    const [corpo, chave] = criarChecklist.mock.calls[0]!;
    expect(chave).toBe('11111111-1111-4111-8111-111111111111');
    expect(corpo).toMatchObject({
      veiculo_id: VEICULO.id,
      condutor_id: CONDUTOR,
      modelo_id: MODELO.id,
      km: 18_300,
      itens_nok: ['buzina'],
      origem: 'web',
      realizado_em: '2026-11-25T14:00:00.000Z',
    });
    expect(corpo.fotos[0]).toMatchObject({
      posicao: 'frente',
      base64: Buffer.from('img-frente').toString('base64'),
      sha256: hash('img-frente'),
      latitude: -11.8,
    });
    expect(corpo).not.toHaveProperty('pre_validacoes_reprovadas');
    expect(corpo.fotos[0]).not.toHaveProperty('validacao_token');
  });

  it('#86: repassa o token de cada foto e a contagem de pré-validações reprovadas', async () => {
    const f = form();
    const dados = JSON.parse(String(f.get('dados')));
    dados.fotos[0].validacao_token = 'tok.sig';
    dados.pre_validacoes_reprovadas = 3;
    f.set('dados', JSON.stringify(dados));
    expect(
      await processarEnvio(f, { sessao: CONDUTORA as never, api, agora: AGORA }),
    ).toMatchObject({ ok: true });
    const [corpo] = criarChecklist.mock.calls[0]!;
    expect(corpo.pre_validacoes_reprovadas).toBe(3);
    expect(corpo.fotos[0].validacao_token).toBe('tok.sig');
    expect(corpo.fotos[1]).not.toHaveProperty('validacao_token');
  });

  it('fora do prazo (sábado): em aprovação por até 10 min', async () => {
    const sabado = new Date('2026-11-28T12:00:00Z');
    const r = await processarEnvio(form({ realizado_em: sabado.toISOString() }), {
      sessao: CONDUTORA as never,
      api,
      agora: sabado,
    });
    expect(r.ok && r.em_aprovacao).toEqual({
      enviado_em: '2026-11-28T12:00:00.000Z',
      aprovacao_ate: '2026-11-28T12:10:00.000Z',
    });
  });

  it('C2 na resposta: em_aprovacao com aprovacao_ate da API', async () => {
    criarChecklist.mockResolvedValueOnce({
      id: 'ck',
      km: 1,
      liberacao: null,
      chamadosAbertos: [],
      fotos: [],
      prazoSituacao: 'em_aprovacao',
      aprovacaoAte: new Date('2026-11-25T14:09:00Z'),
    });
    const r = await processarEnvio(form(), { sessao: CONDUTORA as never, api, agora: AGORA });
    expect(r.ok && r.em_aprovacao).toEqual({
      enviado_em: AGORA.toISOString(),
      aprovacao_ate: '2026-11-25T14:09:00.000Z',
    });
    criarChecklist.mockResolvedValueOnce({
      id: 'ck',
      km: 1,
      liberacao: null,
      chamadosAbertos: [],
      fotos: [],
      prazoSituacao: 'no_prazo',
      aprovacaoAte: null,
    });
    const sabado = new Date('2026-11-28T12:00:00Z');
    const noPrazo = await processarEnvio(form({ realizado_em: sabado.toISOString() }), {
      sessao: CONDUTORA as never,
      api,
      agora: sabado,
    });
    expect(noPrazo.ok && noPrazo.em_aprovacao).toBeNull();
  });
  it('sem permissão, km menor, sem resposta ou sem foto obrigatória: não chama a API', async () => {
    expect(await processarEnvio(form(), { sessao: GESTAO_DIRETORIA as never, api })).toMatchObject({
      ok: false,
      status: 403,
      mensagem: 'Seu perfil não pode fazer checklist.',
    });
    const r = await processarEnvio(form({ km: 100, respostas: [] }, [['frente', 'a']]), {
      sessao: CONDUTORA as never,
      api,
    });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erros?.map((e) => e.mensagem)).toEqual([
      'Tire a foto: Traseira.',
      'Tire a foto: Painel.',
      'O km não pode ser menor que o último registrado (18.240 km).',
      'Responda: Luz de alerta acesa no painel?',
      'Responda: Pneus em bom estado?',
    ]);
    expect(criarChecklist).not.toHaveBeenCalled();
  });

  it('erros da API: 403, 4xx, rede; sem condutor, veículo ou modelo', async () => {
    const d = { sessao: CONDUTORA as never, api };
    criarChecklist.mockRejectedValueOnce(new ApiError(403, 'x'));
    expect(await processarEnvio(form(), d)).toMatchObject({ status: 403 });
    criarChecklist.mockRejectedValueOnce(new ApiError(400, 'km: inválido'));
    expect(await processarEnvio(form(), d)).toMatchObject({
      status: 400,
      mensagem: 'km: inválido',
    });
    criarChecklist.mockRejectedValueOnce(new ApiError(502, 'fora'));
    expect(await processarEnvio(form(), d)).toMatchObject({
      status: 502,
      mensagem: 'Não foi possível falar com o servidor. Tente de novo.',
    });
    vi.mocked(api.modeloVigente).mockResolvedValueOnce(null);
    expect(await processarEnvio(form(), d)).toMatchObject({ status: 409 });
    vi.mocked(api.veiculo).mockResolvedValueOnce(null);
    expect(await processarEnvio(form(), d)).toMatchObject({ status: 404 });
    vi.mocked(api.me).mockResolvedValueOnce({ condutorId: null, nome: null });
    expect(await processarEnvio(form(), { ...d, env: { NODE_ENV: 'production' } })).toMatchObject({
      status: 403,
    });
    expect(await processarEnvio(form({ km: 'x' }), d)).toMatchObject({ status: 400 });
  });
});

describe('validação, refazer foto e km', () => {
  it('404 = pendente; formato da #53 é adaptado; lixo = pendente', async () => {
    vi.mocked(api.validacao).mockResolvedValueOnce(null);
    expect((await consultarValidacao('ck', ['frente'], api)).fotos[0]!.situacao).toBe('pendente');
    vi.mocked(api.validacao).mockResolvedValueOnce(VALIDACAO_53);
    const v = await consultarValidacao('ck', ['frente', 'traseira'], api);
    expect(v.fotos.find((f) => f.posicao === 'traseira')?.situacao).toBe('recusada');
    vi.mocked(api.validacao).mockResolvedValueOnce({ lixo: true });
    expect((await consultarValidacao('ck', ['frente'], api)).situacao).toBe('pendente');
  });

  it('refazer foto: confere o hash e chama POST /checklists/:id/fotos com a posição certa', async () => {
    const f = new FormData();
    f.set('checklist_id', '22222222-2222-4222-8222-222222222222');
    f.set('posicao', 'traseira');
    f.set('sha256', hash('nova'));
    f.set('arquivo', new Blob(['nova'], { type: 'image/jpeg' }), 'traseira.jpg');
    expect(await refazerFoto(f, { sessao: CONDUTORA as never, api })).toEqual({ ok: true });
    const [id, enviado] = vi.mocked(api.enviarFoto).mock.calls[0]!;
    expect(id).toBe('22222222-2222-4222-8222-222222222222');
    expect(enviado.get('posicao')).toBe('traseira');
    expect(enviado.get('sha256')).toBe(hash('nova'));
    expect(enviado.get('validacao_token')).toBeNull();

    f.set('validacao_token', 'tok.sig');
    expect(await refazerFoto(f, { sessao: CONDUTORA as never, api })).toEqual({ ok: true });
    expect(vi.mocked(api.enviarFoto).mock.calls[1]![1].get('validacao_token')).toBe('tok.sig');

    f.set('sha256', hash('outra'));
    expect(await refazerFoto(f, { sessao: CONDUTORA as never, api })).toMatchObject({ ok: false });
    f.set('arquivo', new Blob(['x'], { type: 'image/gif' }));
    expect(await refazerFoto(f, { sessao: CONDUTORA as never, api })).toMatchObject({ ok: false });
    f.delete('arquivo');
    expect(await refazerFoto(f, { sessao: CONDUTORA as never, api })).toMatchObject({ ok: false });
    expect(await refazerFoto(f, { sessao: null, api })).toMatchObject({ ok: false });
  });

  it('escolher km chama PATCH; erro 409 volta com a mensagem da API', async () => {
    const d = { sessao: CONDUTORA as never, api };
    const id = '22222222-2222-4222-8222-222222222222';
    expect(await escolherKm(id, 18_420, 'ia', d)).toEqual({ ok: true });
    expect(api.corrigirKm).toHaveBeenCalledWith(id, 18_420, 'ia');
    vi.mocked(api.corrigirKm).mockRejectedValueOnce(
      new ApiError(409, 'Prazo para corrigir o km encerrado.'),
    );
    expect(await escolherKm(id, 18_420, 'ia', d)).toEqual({
      ok: false,
      mensagem: 'Prazo para corrigir o km encerrado.',
    });
    expect(await escolherKm('x', 1, 'ia', d)).toMatchObject({ ok: false });
    expect(await escolherKm(id, 1, 'ia', { ...d, sessao: null })).toMatchObject({ ok: false });
  });
});
