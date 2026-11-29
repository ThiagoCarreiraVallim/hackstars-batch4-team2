import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@frota/auth';
import { CATEGORIAS_CHAMADO_C5 } from '@frota/domain';
import { ApiError } from './api';
import {
  AGORA,
  CONDUTOR_ID,
  VEICULO_ID,
  apiFalsa,
  chamado,
  semana,
  veiculo,
} from './__fixtures__/campo';
import {
  CATEGORIAS_CHAMADO,
  MAX_BYTES_EVIDENCIA,
  MENSAGEM_FALHA,
  MENSAGENS_EVIDENCIA,
  codigoEvidencia,
  enviarChamado,
  erroDoFormulario,
  estaAtrasado,
  evidenciaObrigatoria,
  fimDoPrazo,
  hexDe,
  lerRespostaEnvio,
  linhasHistorico,
  mensagemObrigatoria,
  ordenarChamados,
  prazoEmDias,
  protocoloDoChamado,
  sha256NoNavegador,
  textoPrazo,
  tipoEvidencia,
  validarEvidencias,
  validarNovaEvidencia,
} from './chamados';
import type { ContextoCampo } from './contexto';

const MB = 1024 * 1024;
const condutor: AuthUser = { roles: ['condutor'] };
const financeiro: AuthUser = { roles: ['financeiro'] };

const ctxOk = (status = 'pendente'): ContextoCampo => {
  const v = { ...veiculo, situacao: semana(status) };
  return {
    tipo: 'ok',
    condutorId: CONDUTOR_ID,
    nome: 'Ana Teste Exemplo',
    primeiroNome: 'Ana',
    filial: 'Cidade Teste',
    filialId: null,
    departamento: null,
    veiculos: [v],
    veiculoAtual: v,
    situacaoChecklist: v.situacao,
    simulado: true,
  };
};

const sha = (texto: string) => createHash('sha256').update(texto).digest('hex');

function montarForm({
  categoria = 'Pneu',
  descricao = 'Pneu dianteiro murcho',
  chave = 'chave-teste-1',
  arquivos = [] as { nome: string; tipo: string; conteudo: string; sha256?: string }[],
} = {}) {
  const fd = new FormData();
  fd.set('categoria', categoria);
  fd.set('descricao', descricao);
  fd.set('chave', chave);
  for (const a of arquivos) {
    fd.append('evidencia', new File([a.conteudo], a.nome, { type: a.tipo }));
    fd.append('sha256', a.sha256 ?? sha(a.conteudo));
  }
  return fd;
}

const foto = { nome: 'pneu.jpg', tipo: 'image/jpeg', conteudo: 'foto-sintetica' };
const video = { nome: 'pneu.mp4', tipo: 'video/mp4', conteudo: 'video-sintetico' };

describe('categorias', () => {
  it('tem as 11 do C5 (as do domain) com prazo e prioridade fixos', () => {
    expect(CATEGORIAS_CHAMADO).toBe(CATEGORIAS_CHAMADO_C5);
    expect(CATEGORIAS_CHAMADO).toHaveLength(11);
    expect(textoPrazo(CATEGORIAS_CHAMADO[0])).toBe('Prazo: 1 dia(s) · prioridade alta');
    expect(textoPrazo(CATEGORIAS_CHAMADO[2])).toBe('Prazo: 3 dia(s) · prioridade média');
    expect(textoPrazo(CATEGORIAS_CHAMADO[6])).toBe('Prazo: 7 dia(s) · prioridade baixa');
  });

  it('exige evidência só em Pneu, Lataria e Vidro', () => {
    expect(['Pneu', 'Lataria', 'Vidro'].every(evidenciaObrigatoria)).toBe(true);
    expect(evidenciaObrigatoria('Freio')).toBe(false);
    expect(evidenciaObrigatoria(undefined)).toBe(false);
  });
});

describe('evidências', () => {
  it('classifica pelo mimetype', () => {
    expect(tipoEvidencia('image/heic')).toBe('foto');
    expect(tipoEvidencia('video/mp4')).toBe('video');
    expect(tipoEvidencia('application/pdf')).toBe('documento');
    expect(tipoEvidencia('video/quicktime')).toBe('video');
    expect(tipoEvidencia('text/plain')).toBeNull();
    // fora da lista da API (MIMETYPES_EVIDENCIA_CHAMADO)
    expect(tipoEvidencia('image/gif')).toBeNull();
    expect(tipoEvidencia('video/3gpp')).toBeNull();
  });

  it('aplica máximo de 5, 10 MB por arquivo e 18 MB no total', () => {
    const img = (size: number) => ({ size, type: 'image/jpeg' });
    expect(validarNovaEvidencia([], img(MB))).toBeNull();
    expect(validarNovaEvidencia(Array(5).fill(img(1)), img(1))).toBe('Máximo de 5 evidências.');
    expect(validarNovaEvidencia([], img(MAX_BYTES_EVIDENCIA + 1))).toBe('Arquivo acima de 10 MB.');
    expect(validarNovaEvidencia([img(9 * MB)], img(9 * MB + 1))).toBe(
      'As evidências passam de 18 MB juntas. Remova alguma.',
    );
    expect(validarNovaEvidencia([], { size: 1, type: 'text/plain' })).toBe(
      MENSAGENS_EVIDENCIA.tipo,
    );
    expect(validarNovaEvidencia([], img(0))).toBe(MENSAGENS_EVIDENCIA.vazio);
  });

  it('valida a lista inteira', () => {
    expect(validarEvidencias([])).toBeNull();
    expect(validarEvidencias(Array(6).fill({ size: 1, type: 'image/png' }))).toBe(
      MENSAGENS_EVIDENCIA.maximo,
    );
    expect(
      validarEvidencias([
        { size: 9 * MB, type: 'image/png' },
        { size: 10 * MB, type: 'video/mp4' },
      ]),
    ).toBe(MENSAGENS_EVIDENCIA.total);
  });

  it('calcula o SHA-256 no navegador igual ao do servidor', async () => {
    expect(await sha256NoNavegador(new Blob(['abc']))).toBe(sha('abc'));
    expect(hexDe(new Uint8Array([0, 15, 255]))).toBe('000fff');
  });

  it('mostra o código curto e a hora de Cuiabá', () => {
    expect(codigoEvidencia('a'.repeat(64), AGORA)).toBe('Código aaaaaaaaaa… · 10:00');
  });
});

describe('meus chamados', () => {
  it('usa o prazo da categoria (C5) da API; sem ele, sla em dias para cima, mínimo 1', () => {
    expect(prazoEmDias(chamado(1, { prazo_dias: 7, sla_horas: 24 }))).toBe(7);
    expect(prazoEmDias({ prazoDias: null, slaHoras: 72 })).toBe(3);
    expect(prazoEmDias({ prazoDias: null, slaHoras: 25 })).toBe(2);
    expect(prazoEmDias({ prazoDias: null, slaHoras: 0 })).toBe(1);
  });

  it('marca atrasado quando o prazo passou e não está resolvido nem cancelado', () => {
    const c = chamado(1); // aberto 21/11 12:00Z, 72 h
    expect(estaAtrasado(c, AGORA)).toBe(true);
    expect(estaAtrasado(c, new Date('2025-11-22T12:00:00Z'))).toBe(false);
    expect(estaAtrasado(chamado(1, { status: 'resolvido' }), AGORA)).toBe(false);
    expect(estaAtrasado(chamado(1, { status: 'cancelado' }), AGORA)).toBe(false);
    // prazo_em da API vale mais que sla_horas
    const lataria = chamado(1, { prazo_em: '2025-11-28T12:00:00Z', prazo_dias: 7 });
    expect(fimDoPrazo(lataria).toISOString()).toBe('2025-11-28T12:00:00.000Z');
    expect(estaAtrasado(lataria, new Date('2025-11-25T12:00:00Z'))).toBe(false);
    expect(estaAtrasado(lataria, new Date('2025-11-28T12:00:01Z'))).toBe(true);
  });

  it('ordena do mais novo para o mais antigo', () => {
    const lista = [chamado(1), chamado(3), chamado(2)];
    expect(ordenarChamados(lista).map((c) => c.abertoEm.getUTCDate())).toEqual([23, 22, 21]);
    expect(lista[0]!.abertoEm.getUTCDate()).toBe(21);
  });

  it('usa o histórico da API ou a abertura + status atual', () => {
    expect(linhasHistorico(chamado(1))).toEqual(['Aberto em 21/11 08:00', 'Aguardando validação']);
    const com = chamado(1, {
      status: 'em_tratamento',
      historico: [{ em: '2025-11-22T15:00:00Z', texto: 'Encaminhado à borracharia' }],
    });
    expect(linhasHistorico(com)).toEqual(['22/11 11:00 · Encaminhado à borracharia']);
  });

  it('usa o protocolo da API ou os 8 primeiros caracteres do id', () => {
    expect(protocoloDoChamado(chamado(1, { protocolo: 'CH-0042' }))).toBe('CH-0042');
    expect(protocoloDoChamado(chamado(1))).toBe('00000000');
    expect(protocoloDoChamado({ id: 'abcdef12-3456', protocolo: null })).toBe('ABCDEF12');
  });
});

describe('formulário no navegador', () => {
  const img = { size: 10, type: 'image/jpeg' };
  it('valida antes de enviar, na mesma ordem do servidor', () => {
    const base = { categoria: 'Freio', descricao: 'Freio rangendo', arquivos: [] };
    expect(erroDoFormulario(base)).toBeNull();
    expect(erroDoFormulario({ ...base, categoria: '' })).toBe('Escolha o tipo do chamado.');
    expect(erroDoFormulario({ ...base, descricao: '  ab  ' })).toContain('pelo menos 5');
    expect(erroDoFormulario({ ...base, descricao: 'x'.repeat(4001) })).toBe(
      'A descrição passa de 4000 caracteres.',
    );
    expect(erroDoFormulario({ ...base, categoria: 'Vidro' })).toBe(mensagemObrigatoria('Vidro'));
    expect(erroDoFormulario({ ...base, categoria: 'Vidro', arquivos: [img] })).toBeNull();
    expect(erroDoFormulario({ ...base, arquivos: Array(6).fill(img) })).toBe(
      MENSAGENS_EVIDENCIA.maximo,
    );
  });

  it('lê a resposta do envio e trata formato inesperado como falha', () => {
    expect(lerRespostaEnvio({ ok: true, mensagem: 'feito' })).toEqual({
      ok: true,
      mensagem: 'feito',
    });
    expect(lerRespostaEnvio('<html>')).toEqual({ ok: false, mensagem: MENSAGEM_FALHA });
    expect(lerRespostaEnvio(null)).toEqual({ ok: false, mensagem: MENSAGEM_FALHA });
  });
});

describe('enviarChamado', () => {
  const enviar = (
    form: FormData | null,
    extra: Partial<Parameters<typeof enviarChamado>[0]> = {},
  ) => {
    const criarChamado = vi.fn(async () => chamado(1, { protocolo: 'CH-0042' }));
    const obterCtx = vi.fn(async () => ctxOk());
    const r = enviarChamado({
      form,
      sessao: condutor,
      obterCtx,
      api: apiFalsa({ criarChamado }),
      ...extra,
    });
    return { r, criarChamado, obterCtx };
  };

  it('recusa sem sessão ou sem permissão, sem ler o contexto', async () => {
    const sem = enviar(montarForm(), { sessao: null });
    expect(await sem.r).toEqual({
      status: 401,
      corpo: { ok: false, mensagem: 'Sua sessão expirou. Entre de novo.' },
    });
    const { r, obterCtx, criarChamado } = enviar(montarForm(), { sessao: financeiro });
    expect(await r).toEqual({
      status: 403,
      corpo: { ok: false, mensagem: 'Seu perfil não pode abrir chamados.' },
    });
    expect(obterCtx).not.toHaveBeenCalled();
    expect(criarChamado).not.toHaveBeenCalled();
  });

  it('recusa com o veículo atual bloqueado ou em aprovação', async () => {
    for (const status of ['bloqueado', 'em_aprovacao']) {
      const { r, criarChamado } = enviar(montarForm({ arquivos: [foto] }), {
        obterCtx: async () => ctxOk(status),
      });
      expect((await r).status).toBe(423);
      expect(criarChamado).not.toHaveBeenCalled();
    }
  });

  it('trata o contexto que não está ok e a falta de veículo', async () => {
    const casos: [ContextoCampo, number][] = [
      [{ tipo: 'sem_sessao' }, 401],
      [{ tipo: 'sem_cadastro' }, 403],
      [{ tipo: 'proibido' }, 403],
      [{ tipo: 'erro', mensagem: 'x' }, 502],
      [{ ...(ctxOk() as Extract<ContextoCampo, { tipo: 'ok' }>), veiculoAtual: null }, 409],
    ];
    for (const [ctx, status] of casos) {
      expect((await enviar(montarForm(), { obterCtx: async () => ctx }).r).status).toBe(status);
    }
  });

  it('exige evidência em Pneu, Lataria e Vidro', async () => {
    for (const categoria of ['Pneu', 'Lataria', 'Vidro']) {
      const { r, criarChamado } = enviar(montarForm({ categoria }));
      expect(await r).toEqual({
        status: 422,
        corpo: { ok: false, mensagem: mensagemObrigatoria(categoria) },
      });
      expect(criarChamado).not.toHaveBeenCalled();
    }
    expect(mensagemObrigatoria('Pneu')).toBe(
      'Para Pneu é preciso anexar pelo menos uma evidência (foto, vídeo ou documento).',
    );
  });

  it('valida categoria, descrição, form e limites', async () => {
    const msg = async (form: FormData | null) => (await enviar(form).r).corpo.mensagem;
    expect(await msg(montarForm({ categoria: 'Banco' }))).toBe('Escolha o tipo do chamado.');
    expect(await msg(montarForm({ categoria: 'Freio', descricao: ' abc ' }))).toContain(
      'pelo menos 5',
    );
    expect(await msg(montarForm({ categoria: 'Freio', descricao: 'x'.repeat(4001) }))).toBe(
      'A descrição passa de 4000 caracteres.',
    );
    expect(await msg(null)).toBe('Formulário inválido. Recarregue a página.');
    const semHash = montarForm({ arquivos: [foto] });
    semHash.append('evidencia', new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect(await msg(semHash)).toBe('Formulário inválido. Recarregue a página.');
    const seis = montarForm({ arquivos: Array(6).fill(foto) });
    expect(await msg(seis)).toBe('Máximo de 5 evidências.');
    expect(await msg(montarForm({ arquivos: [{ ...foto, tipo: 'text/plain' }] }))).toBe(
      MENSAGENS_EVIDENCIA.tipo,
    );
    const grande = 'x'.repeat(MAX_BYTES_EVIDENCIA + 1);
    expect(await msg(montarForm({ arquivos: [{ ...foto, conteudo: grande }] }))).toBe(
      'Arquivo acima de 10 MB.',
    );
    const nove = 'y'.repeat(9 * MB);
    expect(
      await msg(
        montarForm({
          arquivos: [
            { ...foto, conteudo: nove },
            { ...foto, conteudo: `${nove}z` },
          ],
        }),
      ),
    ).toBe('As evidências passam de 18 MB juntas. Remova alguma.');
  });

  it('recusa quando o SHA-256 recalculado diverge', async () => {
    const { r, criarChamado } = enviar(
      montarForm({ arquivos: [{ ...foto, sha256: sha('outro') }] }),
    );
    expect(await r).toEqual({
      status: 422,
      corpo: {
        ok: false,
        mensagem: 'A evidência pneu.jpg chegou diferente do anexado. Anexe de novo.',
      },
    });
    expect(criarChamado).not.toHaveBeenCalled();
    expect((await enviar(montarForm({ arquivos: [{ ...foto, sha256: 'abc' }] })).r).status).toBe(
      422,
    );
  });

  it('monta o corpo com veículo e condutor do servidor e as evidencias (sem `foto`)', async () => {
    const form = montarForm({ arquivos: [video, foto] });
    form.set('veiculo_id', 'veiculo-do-cliente');
    form.set('aberto_por', 'outra-pessoa');
    const { r, criarChamado } = enviar(form);
    expect(await r).toEqual({
      status: 201,
      corpo: { ok: true, mensagem: 'Chamado CH-0042 aberto com 2 evidência(s). Prazo: 3 dia(s).' },
    });
    const b64 = (t: string) => Buffer.from(t).toString('base64');
    expect(criarChamado).toHaveBeenCalledWith(
      {
        veiculo_id: VEICULO_ID,
        aberto_por: CONDUTOR_ID,
        categoria: 'Pneu',
        prioridade: 'media',
        descricao: 'Pneu dianteiro murcho',
        origem: 'web',
        evidencias: [
          {
            tipo: 'video',
            base64: b64(video.conteudo),
            mimetype: 'video/mp4',
            sha256: sha(video.conteudo),
            nome: 'pneu.mp4',
          },
          {
            tipo: 'foto',
            base64: b64(foto.conteudo),
            mimetype: 'image/jpeg',
            sha256: sha(foto.conteudo),
            nome: 'pneu.jpg',
          },
        ],
      },
      'chave-teste-1',
    );
  });

  it('mensagem com o prazo da API; sem protocolo usa o id', async () => {
    const criarChamado = vi.fn(async () => chamado(1, { prazo_dias: 2 }));
    const r = await enviarChamado({
      form: montarForm({ categoria: 'Freio', arquivos: [video] }),
      sessao: condutor,
      obterCtx: async () => ctxOk(),
      api: apiFalsa({ criarChamado }),
    });
    expect(r.corpo.mensagem).toBe('Chamado 00000000 aberto com 1 evidência(s). Prazo: 2 dia(s).');
    const [[corpo]] = criarChamado.mock.calls as unknown as [[Record<string, unknown>]];
    expect(corpo).not.toHaveProperty('foto');
    expect(corpo.prioridade).toBe('alta');
  });

  it('manda todas as evidências, sem cópia em `foto`', async () => {
    const criarChamado = vi.fn(async () => chamado(1));
    const nove = 'y'.repeat(9 * MB);
    await enviarChamado({
      form: montarForm({
        arquivos: [
          { ...foto, conteudo: nove },
          { ...video, conteudo: 'v' },
        ],
      }),
      sessao: condutor,
      obterCtx: async () => ctxOk(),
      api: apiFalsa({ criarChamado }),
    });
    const [[corpo]] = criarChamado.mock.calls as unknown as [[Record<string, unknown>]];
    expect(corpo).not.toHaveProperty('foto');
    expect(corpo.evidencias).toHaveLength(2);
  });

  it('traduz os erros da API', async () => {
    const casos: [unknown, number, string][] = [
      [new ApiError(400, 'categoria inválida'), 422, 'categoria inválida'],
      [new ApiError(401, 'x'), 401, 'Sua sessão expirou. Entre de novo.'],
      [new ApiError(403, 'x'), 403, 'Seu perfil não pode abrir chamados.'],
      [new ApiError(413, 'x'), 413, MENSAGENS_EVIDENCIA.total],
      [new ApiError(500, 'Falha na API (500)'), 502, 'Falha na API (500)'],
      [new Error('zod'), 502, 'Não foi possível abrir o chamado. Tente de novo.'],
    ];
    for (const [erro, status, mensagem] of casos) {
      const r = await enviarChamado({
        form: montarForm({ arquivos: [foto] }),
        sessao: condutor,
        obterCtx: async () => ctxOk(),
        api: apiFalsa({
          criarChamado: async () => {
            throw erro;
          },
        }),
      });
      expect(r).toEqual({ status, corpo: { ok: false, mensagem } });
    }
  });
});
