import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  AcessosRepositorioFalso,
  FILIAL_A,
  FILIAL_B,
  LogtoFalso,
  pessoa,
} from '../__fixtures__/acessos';
import { configTeste } from '../__fixtures__/config';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import { DESENVOLVIMENTO, type Autenticado } from '../auth/usuario-atual';
import { UsuariosService } from '../auth/usuarios.service';
import type { AuditoriaService } from '../core/auditoria.service';
import { AcessosService, situacaoDoAcesso, traduzirPolitica } from './acessos.service';

const JOAO = 'c0000000-0000-4000-8000-000000000001';
const MARIA = 'c0000000-0000-4000-8000-000000000002';
const CARLA = 'c0000000-0000-4000-8000-000000000003';
const CHAVE = 'chave-do-webhook';

function montar() {
  const repo = new AcessosRepositorioFalso();
  const logto = new LogtoFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const usuariosRepo = new UsuariosRepositorioFalso();
  const usuarios = new UsuariosService(
    usuariosRepo,
    logto.management,
    auditoria as unknown as AuditoriaService,
  );
  const servico = new AcessosService(
    repo,
    logto.management,
    usuarios,
    auditoria as unknown as AuditoriaService,
    configTeste({ LOGTO_WEBHOOK_SIGNING_KEY: CHAVE }),
  );
  repo.pessoas.push(
    pessoa({
      pessoaId: JOAO,
      nome: 'João Simulado',
      telefones: ['+5565999990001', '+5565988880002'],
    }),
    pessoa({
      pessoaId: MARIA,
      nome: 'Maria Simulada',
      filialId: FILIAL_B,
      telefones: ['+5565977770003'],
    }),
    pessoa({ pessoaId: CARLA, nome: 'Carla Gestora', papel: 'gestor_filial', telefones: [] }),
  );
  return { repo, logto, auditoria, servico, usuariosRepo };
}

const gestorFilial: Autenticado = {
  ...DESENVOLVIMENTO,
  logtoId: 'logto-carla',
  usuarioId: 'u-carla',
  papel: 'gestor_filial',
  papeis: ['gestor_filial'],
  escopos: ['acessos:resetar'],
  condutorId: CARLA,
  filialId: FILIAL_A,
};
const gestaoFrota: Autenticado = {
  ...DESENVOLVIMENTO,
  logtoId: 'logto-ana',
  usuarioId: 'u-ana',
  papel: 'gestao_frota',
  papeis: ['gestao_frota'],
  escopos: ['acessos:resetar', 'dados_pessoais:ler'],
};

describe('AcessosService.identificar', () => {
  it('celular secundário leva ao username opaco', async () => {
    const { servico, repo } = montar();
    repo.pessoas[0]!.logtoId = 'logto-1';
    expect(await servico.identificar('65988880002', '1.1.1.1')).toEqual({
      situacao: 'ok',
      loginHint: 'p_c0000000000040008000000000000001',
    });
  });

  it.each(['condutor', 'gestor_filial', 'gestao_frota', 'diretoria'] as const)(
    '#127: celular e senha valem para o nível %s',
    async (papel) => {
      const { servico, repo } = montar();
      repo.pessoas[0]!.logtoId = 'logto-1';
      repo.pessoas[0]!.papel = papel;
      expect(await servico.identificar('65988880002', `ip-${papel}`)).toMatchObject({
        situacao: 'ok',
      });
    },
  );

  it('devolve a situação de cada caso', async () => {
    const { servico, repo } = montar();
    const agora = new Date('2026-06-01T12:00:00Z');
    expect((await servico.identificar('65900000000', 'ip')).situacao).toBe('nao_cadastrado');
    expect((await servico.identificar('65999990001', 'ip')).situacao).toBe('sem_acesso');
    repo.pessoas[0]!.logtoId = 'logto-1';
    repo.pessoas[0]!.bloqueadoAte = new Date('2026-06-01T12:30:00Z');
    expect(await servico.identificar('65999990001', 'ip', agora)).toEqual({
      situacao: 'bloqueado',
      ate: '2026-06-01T12:30:00.000Z',
    });
    repo.pessoas[0]!.ativo = false;
    expect((await servico.identificar('65999990001', 'ip')).situacao).toBe('inativo');
  });

  it('limita 5 consultas por celular', async () => {
    const { servico } = montar();
    for (let i = 0; i < 5; i++) await servico.identificar('65900000000', `ip${i}`);
    await expect(servico.identificar('65900000000', 'outro')).rejects.toMatchObject({
      status: 429,
    });
  });
});

describe('AcessosService.listar', () => {
  it('gestor de filial vê só condutores da filial e ele mesmo', async () => {
    const { servico } = montar();
    const r = await servico.listar({ limite: 50, offset: 0, revelar: false }, gestorFilial);
    expect(r.itens.map((i) => i.nome)).toEqual(['João Simulado', 'Carla Gestora']);
    expect(r.itens[0]!.telefones).toEqual(['(65) •••••-0001', '(65) •••••-0002']);
    expect(r.itens[1]!.voce).toBe(true);
    expect(r.itens[0]!.situacao).toBe('sem_acesso');
  });

  it('gestão de frota filtra por filial e revela com dados_pessoais:ler (auditado)', async () => {
    const { servico, auditoria } = montar();
    const r = await servico.listar(
      { filialId: FILIAL_B, limite: 50, offset: 0, revelar: true },
      gestaoFrota,
    );
    expect(r.itens.map((i) => i.telefones)).toEqual([['(65) 97777-0003']]);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'dados_pessoais.revelados' }),
    );
  });

  it('sem o escopo, revelar=1 continua mascarado', async () => {
    const { servico, auditoria } = montar();
    const r = await servico.listar({ limite: 50, offset: 0, revelar: true }, gestorFilial);
    expect(r.itens[0]!.telefones[0]).toContain('•');
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });
});

describe('AcessosService.resetar', () => {
  it('cria a conta no Logto com username opaco, papel e senha de 6 dígitos', async () => {
    const { servico, logto, repo, auditoria, usuariosRepo } = montar();
    usuariosRepo.condutores.push({ id: JOAO, filialId: FILIAL_A });
    const r = await servico.resetar(JOAO, gestorFilial);
    expect(r).toMatchObject({
      telefones: ['(65) •••••-0001', '(65) •••••-0002'],
      foraDaFilial: false,
      contaCriada: true,
      desbloqueioImediato: true,
    });
    expect(r.senhaTemporaria).toMatch(/^\d{6}$/);
    const conta = logto.usuarios[0]!;
    expect(conta).toMatchObject({
      username: 'p_c0000000000040008000000000000001',
      primaryPhone: '5565999990001',
      customData: { condutor_id: JOAO },
      senha: r.senhaTemporaria,
    });
    expect(logto.papeisAtribuidos).toEqual([[conta.id, ['r-condutor']]]);
    expect(logto.desbloqueados).toEqual([[conta.username]]);
    // sincronizou e vinculou pela conta do username
    expect(usuariosRepo.linhas[0]).toMatchObject({ logtoId: conta.id, condutorId: JOAO });
    const evento = auditoria.registrar.mock.calls.at(-1)![0];
    expect(evento).toMatchObject({ acao: 'acesso.senha_resetada', entidadeId: JOAO });
    expect(JSON.stringify(evento)).not.toContain(r.senhaTemporaria);
    expect(repo.pessoas.length).toBe(3);
  });

  it('#127: gestor de frota troca a senha de alguém com aviso e auditoria', async () => {
    const { servico, auditoria } = montar();
    const r = await servico.resetar(JOAO, gestaoFrota);
    // foraDaFilial = a tela mostra o aviso "A ação ficou registrada em seu nome"
    expect(r).toMatchObject({ foraDaFilial: true });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'acesso.senha_resetada',
        entidadeId: JOAO,
        dados: expect.objectContaining({ foraDaFilial: true }),
      }),
    );
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain(r.senhaTemporaria);
  });

  it('conta existente: troca a senha; sem endpoint de desbloqueio avisa', async () => {
    const { servico, logto, repo } = montar();
    logto.usuarios.push({
      id: 'logto-joao',
      username: 'p_c0000000000040008000000000000001',
      name: 'João',
      primaryEmail: null,
      primaryPhone: null,
      senha: 'antiga',
    });
    repo.pessoas[0]!.logtoId = 'logto-joao';
    logto.statusDesbloqueio = 404;
    const r = await servico.resetar(JOAO, gestaoFrota);
    expect(r).toMatchObject({ contaCriada: false, foraDaFilial: true, desbloqueioImediato: false });
    expect(logto.usuarios[0]!.senha).toBe(r.senhaTemporaria);
    expect(repo.pessoas[0]!.trocarSenha).toBe(true);
  });

  it('telefone já usado no Logto: cria sem ele', async () => {
    const { servico, logto } = montar();
    logto.telefoneEmUso = true;
    await servico.resetar(JOAO, gestaoFrota);
    expect(logto.usuarios[0]!.primaryPhone).toBeNull();
  });

  it('fora da área → 403; a si mesmo → 409; inexistente → 404', async () => {
    const { servico } = montar();
    await expect(servico.resetar(MARIA, gestorFilial)).rejects.toMatchObject({ status: 403 });
    await expect(servico.resetar(CARLA, gestorFilial)).rejects.toMatchObject({ status: 409 });
    await expect(
      servico.resetar(CARLA, { ...gestorFilial, condutorId: null }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      servico.resetar('c0000000-0000-4000-8000-000000000099', gestaoFrota),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('AcessosService.trocarSenha', () => {
  function comConta(senha: string, trocarSenha = true) {
    const m = montar();
    m.logto.usuarios.push({
      id: 'logto-joao',
      username: 'p_x',
      name: 'João',
      primaryEmail: null,
      primaryPhone: null,
      senha,
    });
    const usuario: Autenticado = {
      ...DESENVOLVIMENTO,
      logtoId: 'logto-joao',
      usuarioId: 'u-joao',
      condutorId: JOAO,
      trocarSenha,
    };
    return { ...m, usuario };
  }

  it('troca a senha temporária, audita sem a senha', async () => {
    const { servico, logto, usuario, auditoria } = comConta('483920');
    await servico.trocarSenha(usuario, { novaSenha: 'caminhao-azul-77' });
    expect(logto.usuarios[0]!.senha).toBe('caminhao-azul-77');
    const evento = auditoria.registrar.mock.calls.at(-1)![0];
    expect(evento).toMatchObject({ acao: 'acesso.senha_trocada', dados: { obrigatoria: true } });
    expect(JSON.stringify(evento)).not.toContain('caminhao');
  });

  it('recusa regras locais, igual à temporária e a política do Logto', async () => {
    const { servico, logto, usuario } = comConta('48392011');
    await expect(servico.trocarSenha(usuario, { novaSenha: 'curta' })).rejects.toThrow(
      /8 caracteres/,
    );
    await expect(servico.trocarSenha(usuario, { novaSenha: '12990001' })).rejects.toThrow(
      /celular/,
    );
    await expect(servico.trocarSenha(usuario, { novaSenha: '48392011' })).rejects.toThrow(
      /diferente da temporária/,
    );
    logto.politicaRecusa = ['password_rejected.pwned', 'password_rejected.restricted.sequence'];
    await expect(servico.trocarSenha(usuario, { novaSenha: 'abcdefgh' })).rejects.toThrow(
      'Esta senha é fácil de adivinhar. Escolha outra. Evite sequências como 123 ou abc.',
    );
  });

  it('sem senha temporária exige a atual', async () => {
    const { servico, usuario } = comConta('atual-123', false);
    await expect(servico.trocarSenha(usuario, { novaSenha: 'nova-senha-1' })).rejects.toMatchObject(
      {
        status: 400,
      },
    );
    await expect(
      servico.trocarSenha(usuario, { novaSenha: 'nova-senha-1', senhaAtual: 'errada' }),
    ).rejects.toThrow('Senha atual incorreta.');
    await servico.trocarSenha(usuario, { novaSenha: 'nova-senha-1', senhaAtual: 'atual-123' });
  });

  it('token de serviço não troca senha', async () => {
    const { servico } = montar();
    await expect(
      servico.trocarSenha(DESENVOLVIMENTO, { novaSenha: 'qualquer-1' }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('AcessosService.eventoLogto', () => {
  const assinar = (corpo: string, chave = CHAVE) =>
    createHmac('sha256', chave).update(corpo).digest('hex');

  it('assinatura inválida → 401; sem chave → 503', async () => {
    const { servico } = montar();
    const corpo = Buffer.from('{"event":"PostSignIn"}');
    await expect(servico.eventoLogto(corpo, assinar('x'))).rejects.toMatchObject({ status: 401 });
    await expect(servico.eventoLogto(corpo, 'zz')).rejects.toMatchObject({ status: 401 });
    await expect(servico.eventoLogto(undefined, 'aa')).rejects.toMatchObject({ status: 401 });
    const semChave = new AcessosService(
      new AcessosRepositorioFalso(),
      new LogtoFalso().management,
      {} as UsuariosService,
      {} as AuditoriaService,
      configTeste(),
    );
    await expect(semChave.eventoLogto(corpo, assinar('x'))).rejects.toMatchObject({ status: 503 });
  });

  it('PostSignIn audita auth.login e grava o último acesso', async () => {
    const { servico, repo, auditoria } = montar();
    Object.assign(repo.pessoas[0]!, { logtoId: 'logto-1', usuarioId: 'u-1' });
    const json = JSON.stringify({ event: 'PostSignIn', userId: 'logto-1' });
    await servico.eventoLogto(Buffer.from(json), assinar(json));
    expect(repo.pessoas[0]!.ultimoAcessoEm).toBeInstanceOf(Date);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'auth.login', atorId: 'logto-1', entidadeId: 'u-1' }),
    );
  });

  it('PostSignIn relê os papéis no Logto de quem já está em usuarios (#126)', async () => {
    const { servico, logto, usuariosRepo, auditoria } = montar();
    logto.usuarios.push({
      id: 'logto-7',
      username: 'gestora',
      name: 'Gestora',
      primaryEmail: null,
      primaryPhone: null,
    });
    logto.catalogo.push({ id: 'r-gf', name: 'gestor_filial' });
    logto.papeisAtribuidos.push(['logto-7', ['r-gf']]);
    await usuariosRepo.salvarDoLogto({ logtoId: 'logto-7', papeisLogto: [] });
    const json = JSON.stringify({ event: 'PostSignIn', userId: 'logto-7' });
    await servico.eventoLogto(Buffer.from(json), assinar(json));
    expect(usuariosRepo.linhas[0]).toMatchObject({
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuario.papeis_alterados' }),
    );
  });

  it('Identifier.Lockout grava bloqueado_ate por 60 min e audita sem o identificador', async () => {
    const { servico, repo, auditoria } = montar();
    const agora = new Date('2026-06-01T12:00:00Z');
    const json = JSON.stringify({
      event: 'Identifier.Lockout',
      type: 'username',
      value: 'p_c0000000000040008000000000000001',
    });
    await servico.eventoLogto(Buffer.from(json), assinar(json), agora);
    expect(repo.pessoas[0]!.bloqueadoAte).toEqual(new Date('2026-06-01T13:00:00Z'));
    const evento = auditoria.registrar.mock.calls.at(-1)![0];
    expect(evento.acao).toBe('auth.bloqueio');
    expect(JSON.stringify(evento)).not.toContain('p_c0000');
  });

  it('evento desconhecido passa; JSON inválido → 400', async () => {
    const { servico, auditoria } = montar();
    const json = JSON.stringify({ event: 'User.Created' });
    await servico.eventoLogto(Buffer.from(json), assinar(json));
    expect(auditoria.registrar).not.toHaveBeenCalled();
    await expect(servico.eventoLogto(Buffer.from('{'), assinar('{'))).rejects.toMatchObject({
      status: 400,
    });
    await expect(servico.eventoLogto(Buffer.from('{}'), assinar('{}'))).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe('funções auxiliares', () => {
  it('situacaoDoAcesso e traduzirPolitica', () => {
    const agora = new Date();
    const p = pessoa({ pessoaId: JOAO, logtoId: 'x' });
    expect(situacaoDoAcesso(p, agora)).toBe('ativo');
    expect(situacaoDoAcesso({ ...p, trocarSenha: true }, agora)).toBe('aguardando_nova_senha');
    expect(traduzirPolitica(['outro'])).toBe('A senha não atende à política de senhas.');
    expect(traduzirPolitica([])).toBe('A senha não atende à política de senhas.');
  });
});

describe('AcessosService.criarAcesso e trocarPapel (cadastro #44)', () => {
  it('cria a conta de quem acabou de ser cadastrado, mesmo gestor, com troca obrigatória', async () => {
    const { servico, logto, auditoria } = montar();
    logto.catalogo.push({ id: 'r-gestor', name: 'gestor_filial' });
    const r = await servico.criarAcesso(CARLA, gestaoFrota);
    expect(r.senhaTemporaria).toMatch(/^\d{6}$/);
    expect(logto.papeisAtribuidos).toEqual([[r.logtoId, ['r-gestor']]]);
    const evento = auditoria.registrar.mock.calls.at(-1)![0];
    expect(evento).toMatchObject({ acao: 'acesso.criado', entidadeId: CARLA });
    expect(JSON.stringify(evento)).not.toContain(r.senhaTemporaria);
  });

  it('pessoa inexistente: 404', async () => {
    const { servico } = montar();
    await expect(
      servico.criarAcesso('c0000000-0000-4000-8000-000000000099', gestaoFrota),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('troca o nível no Logto e mantém papéis fora do cadastro', async () => {
    const { servico, logto, repo } = montar();
    logto.catalogo.push(
      { id: 'r-gestor', name: 'gestor_filial' },
      { id: 'r-ti', name: 'admin_ti' },
    );
    expect(await servico.trocarPapel(JOAO, 'gestor_filial')).toBe(false);
    const { logtoId } = await servico.criarAcesso(JOAO, gestaoFrota);
    repo.pessoas[0]!.logtoId = logtoId;
    logto.papeisAtribuidos.push([logtoId, ['r-ti']]);
    expect(await servico.trocarPapel(JOAO, 'gestor_filial')).toBe(true);
    expect(logto.removidos).toEqual(['r-condutor']);
    expect(logto.papeisAtribuidos.at(-1)).toEqual([logtoId, ['r-gestor']]);
  });
});
