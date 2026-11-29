import { PAPEIS, variantesTelefoneE164, type Papel } from '@frota/domain';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import {
  AgenteIdentidadeRepositorio,
  type CondutorIdentidade,
  type UsuarioIdentidade,
} from './agente-identidade.repositorio';
import type {
  Consentimento,
  ConsentimentoResposta,
  Identidade,
  Pergunta,
} from './agente-identidade.schema';

/** As rotas /agente/* são só do token de serviço do agente (sessão de pessoa = 403). */
export function exigirServico(usuario: Autenticado): void {
  if (usuario.tipo !== 'servico') {
    throw new ForbiddenException('Rota exclusiva do agente de WhatsApp.');
  }
}

export const primeiroNome = (nome: string | null | undefined): string | null =>
  nome?.trim().split(/\s+/)[0] || null;

const ehPapel = (p: string): p is Papel => (PAPEIS as readonly string[]).includes(p);

/** Um só: dois usuários ativos com o mesmo número = ninguém (não adivinha quem é). */
const unico = (lista: UsuarioIdentidade[]) => (lista.length === 1 ? lista[0]! : null);

const DESCONHECIDO: Identidade = Object.freeze({
  tipo: 'desconhecido',
  usuarioId: null,
  condutorId: null,
  papeis: [],
  nomeCurto: null,
  consentimento: false,
}) as Identidade;

@Injectable()
export class AgenteIdentidadeService {
  constructor(
    private readonly repo: AgenteIdentidadeRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * Quem é o número: procura o usuário pelo telefone dele (`usuarios.telefone`, do Logto) e o
   * cadastro pelos telefones da pessoa (`telefones_pessoa`), com e sem o nono dígito, e liga
   * os dois por `usuarios.condutor_id`. Suspenso ou inativo não conta.
   */
  async identidade(telefoneE164: string): Promise<Identidade> {
    const e164 = variantesTelefoneE164(telefoneE164);
    const digitos = e164.map((t) => t.slice(1));
    const [usuarios, porTelefone] = await Promise.all([
      this.repo.usuariosPorTelefone(digitos),
      this.repo.condutorPorTelefones(e164),
    ]);
    let usuario = unico(usuarios);
    let condutor: CondutorIdentidade | null = porTelefone;
    if (!usuario && condutor) usuario = unico(await this.repo.usuariosDoCondutor(condutor.id));
    if (usuario?.condutorId && !condutor) condutor = await this.repo.condutor(usuario.condutorId);
    if (!usuario && !condutor) return { ...DESCONHECIDO, papeis: [] };
    return {
      tipo: usuario ? 'usuario' : 'condutor',
      usuarioId: usuario?.id ?? null,
      condutorId: condutor?.id ?? null,
      papeis: usuario ? usuario.papeis.filter(ehPapel) : [condutor!.papel],
      nomeCurto: primeiroNome(usuario?.nome ?? condutor?.nome),
      consentimento: Boolean(usuario?.consentimentoEm),
    };
  }

  /** SIM grava a data; SAIR apaga. Os dois vão para o audit_log com o usuário como ator. */
  async consentimento(
    { usuarioId, aceito }: Consentimento,
    agora = new Date(),
  ): Promise<ConsentimentoResposta> {
    const usuario = await this.usuarioAtivo(usuarioId);
    const quando = aceito ? agora : null;
    await this.repo.definirConsentimento(usuarioId, quando);
    await this.auditoria.registrar({
      atorId: usuario.logtoId,
      acao: aceito ? 'usuario.agente_consentimento_dado' : 'usuario.agente_consentimento_revogado',
      entidade: 'usuario',
      entidadeId: usuarioId,
      dados: { canal: 'whatsapp', antes: Boolean(usuario.consentimentoEm) },
    });
    return { usuarioId, consentimento: aceito, consentimentoEm: quando };
  }

  /**
   * `agente.pergunta`: quem perguntou, o tamanho e as ferramentas usadas. Nunca o texto da
   * pergunta nem o da resposta.
   */
  async registrarPergunta(p: Pergunta): Promise<void> {
    const usuario = await this.usuarioAtivo(p.usuarioId);
    await this.auditoria.registrar({
      atorId: usuario.logtoId,
      acao: 'agente.pergunta',
      entidade: 'usuario',
      entidadeId: p.usuarioId,
      dados: { canal: p.canal, tamanho: p.tamanho, ferramentas: p.ferramentas },
    });
  }

  private async usuarioAtivo(usuarioId: string): Promise<UsuarioIdentidade> {
    const usuario = await this.repo.usuario(usuarioId);
    if (!usuario) throw new NotFoundException('Usuário não encontrado ou inativo.');
    return usuario;
  }
}
