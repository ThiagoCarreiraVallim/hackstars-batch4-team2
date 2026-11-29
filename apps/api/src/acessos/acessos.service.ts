// Login por celular e senha (#56): identifica a pessoa pelo celular, reseta a senha (senha
// temporária de 6 dígitos), troca obrigatória e eventos do Logto (login e bloqueio).
// A senha nunca é gravada aqui nem no audit_log: vive só no Logto.
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  can,
  condutorIdDoUsername,
  ehUsernameDePessoa,
  formatarCelular,
  gerarSenhaTemporaria,
  mascararCelular,
  motivoSenhaRecusada,
  usernameDaPessoa,
} from '@frota/auth';
import { NIVEIS_CADASTRO, variantesTelefoneE164, type Papel } from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Config } from '../config/config';
import { AuditoriaService } from '../core/auditoria.service';
import { CONFIG } from '../core/tokens';
import { escopoDaSessao } from '../auth/escopo';
import { LogtoManagement, type UsuarioLogto } from '../auth/logto-management';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { UsuariosService } from '../auth/usuarios.service';
import { AcessosRepositorio, type PessoaAcesso } from './acessos.repositorio';
import {
  eventoLogtoSchema,
  type ListarAcessos,
  type SituacaoAcesso,
  type SituacaoIdentificar,
  type TrocarSenha,
} from './acessos.schema';
import { LimiteTentativas } from './limite-tentativas';

const DEZ_MIN = 10 * 60_000;
/** Igual ao `sentinelPolicy.lockoutDuration` do bootstrap do Logto. */
export const BLOQUEIO_MIN = 60;

export interface RespostaIdentificar {
  situacao: SituacaoIdentificar;
  loginHint?: string;
  ate?: string;
}

/** Códigos `password_rejected.*` do Logto em pt-BR. */
const POLITICA_SENHA: [prefixo: string, mensagem: string][] = [
  ['password_rejected.too_short', 'A senha é curta demais.'],
  ['password_rejected.too_long', 'A senha é longa demais.'],
  ['password_rejected.character_types', 'Misture letras, números ou símbolos.'],
  ['password_rejected.unsupported_characters', 'A senha tem caracteres não aceitos.'],
  ['password_rejected.pwned', 'Esta senha é fácil de adivinhar. Escolha outra.'],
  ['password_rejected.restricted.repetition', 'Evite caracteres repetidos.'],
  ['password_rejected.restricted.sequence', 'Evite sequências como 123 ou abc.'],
  ['password_rejected.restricted.user_info', 'Não use os seus dados pessoais na senha.'],
  ['password_rejected.restricted', 'Evite palavras como frotai, amazonia ou senha.'],
];

export function traduzirPolitica(codigos: string[]): string {
  const mensagens = new Set(
    codigos.map(
      (c) =>
        POLITICA_SENHA.find(([p]) => c.startsWith(p))?.[1] ??
        'A senha não atende à política de senhas.',
    ),
  );
  return [...mensagens].join(' ') || 'A senha não atende à política de senhas.';
}

export function situacaoDoAcesso(p: PessoaAcesso, agora: Date): SituacaoAcesso {
  if (!p.logtoId) return 'sem_acesso';
  if (p.bloqueadoAte && p.bloqueadoAte > agora) return 'bloqueado';
  return p.trocarSenha ? 'aguardando_nova_senha' : 'ativo';
}

/** Área do ator: gestor de filial vê só condutores das suas filiais; os outros, todos. */
export function areaDoAtor(usuario: Autenticado): { filialIds?: string[]; papeis?: Papel[] } {
  const escopo = escopoDaSessao(usuario);
  if (usuario.papel !== 'gestor_filial') return { filialIds: escopo.filialIds };
  return {
    filialIds: escopo.filialIds ?? (usuario.filialId ? [usuario.filialId] : []),
    papeis: ['condutor'],
  };
}

/** Quem cada nível pode resetar. */
const RESETAVEIS: Record<'gestor_filial' | 'outros', readonly Papel[]> = {
  gestor_filial: ['condutor'],
  outros: ['condutor', 'gestor_filial'],
};

function assinaturaConfere(corpo: Buffer, assinatura: string, chave: string): boolean {
  const esperada = createHmac('sha256', chave).update(corpo).digest();
  const recebida = Buffer.from(assinatura, 'hex');
  return recebida.length === esperada.length && timingSafeEqual(recebida, esperada);
}

@Injectable()
export class AcessosService {
  private readonly porCelular = new LimiteTentativas(5, DEZ_MIN);
  private readonly porIp = new LimiteTentativas(30, DEZ_MIN);

  constructor(
    private readonly repo: AcessosRepositorio,
    private readonly logto: LogtoManagement,
    private readonly usuarios: UsuariosService,
    private readonly auditoria: AuditoriaService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  /** POST /auth/identificar. Não loga o celular. */
  async identificar(celular: string, ip: string, agora = new Date()): Promise<RespostaIdentificar> {
    const variantes = variantesTelefoneE164(celular);
    const okIp = this.porIp.registrar(ip);
    const okCelular = this.porCelular.registrar(variantes[0] ?? celular);
    if (!okIp || !okCelular) {
      throw new HttpException(
        'Muitas tentativas. Aguarde alguns minutos.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const p = await this.repo.pessoaPorTelefones(variantes);
    if (!p) return { situacao: 'nao_cadastrado' };
    if (!p.ativo || p.cadastroBloqueado) return { situacao: 'inativo' };
    if (!p.logtoId) return { situacao: 'sem_acesso' };
    if (p.bloqueadoAte && p.bloqueadoAte > agora) {
      return { situacao: 'bloqueado', ate: p.bloqueadoAte.toISOString() };
    }
    return { situacao: 'ok', loginHint: usernameDaPessoa(p.pessoaId) };
  }

  /** GET /acessos: pessoas da área do ator, com telefones mascarados. */
  async listar(filtro: ListarAcessos, usuario: Autenticado, agora = new Date()) {
    const area = areaDoAtor(usuario);
    let filialIds = area.filialIds;
    if (filtro.filialId) {
      filialIds = filialIds ? filialIds.filter((f) => f === filtro.filialId) : [filtro.filialId];
    }
    const { itens, total } = await this.repo.listar({
      filialIds,
      papeis: area.papeis,
      incluirPessoaId: usuario.condutorId,
      busca: filtro.busca || undefined,
      limite: filtro.limite,
      offset: filtro.offset,
    });
    const revelar =
      filtro.revelar &&
      can({ scopes: usuario.escopos, roles: usuario.papeis }, 'dados_pessoais:ler');
    if (revelar && itens.length) {
      await this.auditoria.registrar({
        atorId: atorId(usuario),
        acao: 'dados_pessoais.revelados',
        entidade: 'condutor',
        dados: {
          rota: 'GET /acessos',
          campos: ['telefones'],
          pessoaIds: itens.map((i) => i.pessoaId),
        },
      });
    }
    return {
      itens: itens.map((p) => ({
        pessoaId: p.pessoaId,
        nome: p.nome,
        papel: p.papel,
        departamento: p.departamento,
        telefones: p.telefones.map(revelar ? formatarCelular : mascararCelular),
        situacao: situacaoDoAcesso(p, agora),
        ultimoAcessoEm: p.ultimoAcessoEm?.toISOString() ?? null,
        voce: p.pessoaId === usuario.condutorId,
      })),
      total,
    };
  }

  /** POST /acessos/:pessoaId/reset: gera a senha temporária (mostrada uma vez). */
  async resetar(pessoaId: string, ator: Autenticado) {
    const p = await this.repo.pessoa(pessoaId);
    if (!p) throw new NotFoundException('Pessoa não encontrada.');
    if (ator.condutorId === p.pessoaId) {
      throw new ConflictException('Para mudar a sua senha, use Trocar senha.');
    }
    const area = areaDoAtor(ator);
    const resetaveis = RESETAVEIS[ator.papel === 'gestor_filial' ? 'gestor_filial' : 'outros'];
    if (!resetaveis.includes(p.papel) || (area.filialIds && !area.filialIds.includes(p.filialId))) {
      throw new ForbiddenException('Esta pessoa não é da sua área.');
    }

    const { senhaTemporaria, contaCriada, desbloqueou } = await this.emitirSenha(p);
    const foraDaFilial = !(ator.papel === 'gestor_filial' && ator.filialId === p.filialId);

    await this.auditoria.registrar({
      atorId: atorId(ator),
      acao: 'acesso.senha_resetada',
      entidade: 'condutor',
      entidadeId: p.pessoaId,
      dados: { pessoaId: p.pessoaId, contaCriada, foraDaFilial, desbloqueou },
    });
    return {
      senhaTemporaria,
      telefones: p.telefones.map(mascararCelular),
      foraDaFilial,
      contaCriada,
      desbloqueioImediato: desbloqueou,
    };
  }

  /** Senha temporária nova: cria a conta no Logto se faltar, exige troca e desbloqueia. */
  private async emitirSenha(p: PessoaAcesso) {
    const senhaTemporaria = gerarSenhaTemporaria();
    const username = usernameDaPessoa(p.pessoaId);
    let conta = await this.contaNoLogto(username);
    const contaCriada = !conta;
    if (conta) {
      await this.logto.alterarSenha(conta.id, senhaTemporaria);
    } else {
      conta = await this.criarConta(p, username, senhaTemporaria);
    }
    await this.usuarios.sincronizarUm(conta.id);
    await this.repo.marcarReset(conta.id);
    const desbloqueou = await this.logto.desbloquear(username).catch(() => false);
    return { senhaTemporaria, contaCriada, desbloqueou, logtoId: conta.id };
  }

  /**
   * Cadastro (#44): acesso de quem acabou de ser cadastrado. Quem chama (CadastroService) já
   * conferiu a permissão de cadastrar; aqui não vale a regra "quem reseta quem".
   */
  async criarAcesso(pessoaId: string, ator: Autenticado) {
    const p = await this.repo.pessoa(pessoaId);
    if (!p) throw new NotFoundException('Pessoa não encontrada.');
    const { senhaTemporaria, logtoId } = await this.emitirSenha(p);
    await this.auditoria.registrar({
      atorId: atorId(ator),
      acao: 'acesso.criado',
      entidade: 'condutor',
      entidadeId: p.pessoaId,
      dados: { pessoaId: p.pessoaId, papel: p.papel },
    });
    return { senhaTemporaria, logtoId, telefones: p.telefones.map(mascararCelular) };
  }

  /** Correção do nível de acesso: troca o papel da conta no Logto (se a pessoa tiver conta). */
  async trocarPapel(pessoaId: string, novo: Papel): Promise<boolean> {
    const p = await this.repo.pessoa(pessoaId);
    if (!p?.logtoId) return false;
    const catalogo = await this.logto.catalogoDePapeis();
    const atuais = await this.logto.papeisDoUsuario(p.logtoId);
    for (const nome of atuais) {
      const papel = catalogo.find((r) => r.name === nome);
      // só troca os níveis do cadastro; papéis de outros apps do Logto ficam
      const nivel = (NIVEIS_CADASTRO as readonly string[]).includes(nome);
      if (papel && nivel && nome !== novo) await this.logto.removerPapel(p.logtoId, papel.id);
    }
    const alvo = catalogo.find((r) => r.name === novo);
    if (alvo && !atuais.includes(novo)) await this.logto.atribuirPapeis(p.logtoId, [alvo.id]);
    await this.usuarios.sincronizarUm(p.logtoId);
    return true;
  }

  private async contaNoLogto(username: string): Promise<UsuarioLogto | null> {
    const { usuarios } = await this.logto.buscarUsuarios({
      busca: username,
      pagina: 1,
      porPagina: 5,
    });
    return usuarios.find((u) => u.username === username) ?? null;
  }

  private async criarConta(p: PessoaAcesso, username: string, senha: string) {
    const base = {
      username,
      name: p.nome,
      password: senha,
      customData: { condutor_id: p.pessoaId },
    };
    const telefone = p.telefones[0]?.replace(/\D/g, '');
    let conta: UsuarioLogto;
    try {
      conta = await this.logto.criarUsuario(telefone ? { ...base, primaryPhone: telefone } : base);
    } catch (erro) {
      // telefone já usado por outra conta do Logto: cria sem ele (o login é pelo username)
      if (
        !telefone ||
        !(erro instanceof ConflictException || erro instanceof UnprocessableEntityException)
      )
        throw erro;
      conta = await this.logto.criarUsuario(base);
    }
    const papel = (await this.logto.catalogoDePapeis()).find((r) => r.name === p.papel);
    if (papel) await this.logto.atribuirPapeis(conta.id, [papel.id]);
    return conta;
  }

  /** POST /me/senha: troca a senha (obrigatória depois do reset). */
  async trocarSenha(usuario: Autenticado, dto: TrocarSenha, agora = new Date()): Promise<void> {
    const logtoId = usuario.usuarioId ? usuario.logtoId : null;
    if (usuario.tipo !== 'pessoa' || !logtoId) {
      throw new BadRequestException('Só quem entra pelo Logto troca a senha aqui.');
    }
    if (!usuario.trocarSenha) {
      if (!dto.senhaAtual) throw new BadRequestException('Digite a senha atual.');
      if (!(await this.logto.verificarSenha(logtoId, dto.senhaAtual))) {
        throw new UnprocessableEntityException('Senha atual incorreta.');
      }
    }
    const telefones = usuario.condutorId
      ? ((await this.repo.pessoa(usuario.condutorId))?.telefones ?? [])
      : [];
    const motivo = motivoSenhaRecusada(dto.novaSenha, { telefones });
    if (motivo) throw new UnprocessableEntityException(motivo);
    if (await this.logto.verificarSenha(logtoId, dto.novaSenha)) {
      throw new UnprocessableEntityException(
        usuario.trocarSenha
          ? 'Escolha uma senha diferente da temporária.'
          : 'Escolha uma senha diferente da atual.',
      );
    }
    const politica = await this.logto.checarPoliticaSenha(dto.novaSenha, logtoId);
    if (!politica.ok) throw new UnprocessableEntityException(traduzirPolitica(politica.codigos));

    await this.logto.alterarSenha(logtoId, dto.novaSenha);
    await this.repo.marcarSenhaTrocada(logtoId, agora);
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'acesso.senha_trocada',
      entidade: 'usuario',
      entidadeId: usuario.usuarioId,
      dados: { obrigatoria: usuario.trocarSenha },
    });
    // apaga o cache do AuthGuard: a próxima requisição já vê trocar_senha = false
    await this.usuarios.sincronizarUm(logtoId);
  }

  /** POST /auth/eventos-logto: confere a assinatura e trata PostSignIn e Identifier.Lockout. */
  async eventoLogto(
    corpoCru: Buffer | undefined,
    assinatura: string | undefined,
    agora = new Date(),
  ): Promise<void> {
    const chave = this.config.LOGTO_WEBHOOK_SIGNING_KEY;
    if (!chave) {
      throw new ServiceUnavailableException('Webhook do Logto sem LOGTO_WEBHOOK_SIGNING_KEY.');
    }
    if (!corpoCru || !assinatura || !assinaturaConfere(corpoCru, assinatura, chave)) {
      throw new UnauthorizedException('Assinatura do webhook inválida.');
    }
    let json: unknown;
    try {
      json = JSON.parse(corpoCru.toString('utf8'));
    } catch {
      throw new BadRequestException('Corpo do webhook não é JSON.');
    }
    const evento = eventoLogtoSchema.safeParse(json);
    if (!evento.success) throw new BadRequestException('Evento do Logto inválido.');
    const { event, userId, type, value } = evento.data;

    if (event === 'PostSignIn' && userId) {
      const id = await this.repo.registrarLogin(userId, agora);
      await this.auditoria.registrar({
        atorId: userId,
        acao: 'auth.login',
        entidade: 'usuario',
        entidadeId: id,
        origem: 'sistema',
      });
      // o Logto não tem evento de papel atribuído: relê os papéis a cada login (#126)
      await this.usuarios.ressincronizarPapeis(userId, agora);
    } else if (event === 'Identifier.Lockout') {
      const ate = new Date(agora.getTime() + BLOQUEIO_MIN * 60_000);
      const condutorId = type === 'username' ? condutorIdDoUsername(value) : null;
      const id = condutorId ? await this.repo.registrarBloqueio(condutorId, ate) : null;
      await this.auditoria.registrar({
        atorId: 'sistema',
        acao: 'auth.bloqueio',
        entidade: 'usuario',
        entidadeId: id,
        origem: 'sistema',
        // sem o identificador: pode ser e-mail ou telefone de quem tentou
        dados: { ate: ate.toISOString(), contaDePessoa: ehUsernameDePessoa(value) },
      });
    }
  }
}
