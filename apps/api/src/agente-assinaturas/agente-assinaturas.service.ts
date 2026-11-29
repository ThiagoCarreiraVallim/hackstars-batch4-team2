// Resumos agendados por WhatsApp (#104): cada pessoa liga e desliga os próprios resumos, pela
// tela Minha conta (sessão) ou pelo WhatsApp (token delegado do agente). Ligar exige um papel
// que pode assinar o tipo (`PAPEIS_RESUMO`); desligar vale sempre. Auditoria
// `agente_assinatura.alterada` com o tipo, o estado e o canal.
import {
  AGENDA_PADRAO_RESUMO,
  DESCRICOES_RESUMO,
  TITULOS_RESUMO,
  TIPOS_RESUMO,
  descreverAgendaResumo,
  tiposResumoDoPapel,
  type TipoResumo,
} from '@frota/domain';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import type { AlterarAssinaturas, Assinatura, Assinaturas } from './agente-assinaturas.schema';
import {
  AgenteAssinaturasRepositorio,
  type GravarAssinatura,
  type LinhaAssinatura,
} from './agente-assinaturas.repositorio';

export const MSG_SO_PESSOA = 'Os resumos são de cada pessoa: entre com a sua conta.';
export const MSG_TIPO_INDISPONIVEL = 'Esse resumo não está disponível para o seu perfil.';

/** id em `usuarios` de quem chamou; token de serviço e sessão sem usuário = 403. */
export function donoDasAssinaturas(usuario: Autenticado): string {
  if (usuario.tipo !== 'pessoa' || !usuario.usuarioId) {
    throw new ForbiddenException(MSG_SO_PESSOA);
  }
  return usuario.usuarioId;
}

const canal = (usuario: Autenticado) => (usuario.delegado ? 'whatsapp' : 'web');

function apresentar(
  tipo: TipoResumo,
  linha: LinhaAssinatura | undefined,
  disponivel: boolean,
): Assinatura {
  const agenda = linha ?? { ...AGENDA_PADRAO_RESUMO[tipo], ativo: false, ultimoEnvioEm: null };
  return {
    tipo,
    titulo: TITULOS_RESUMO[tipo],
    descricao: DESCRICOES_RESUMO[tipo],
    ativo: agenda.ativo,
    horario: agenda.horario,
    dia: agenda.dia,
    agenda: descreverAgendaResumo({ tipo, horario: agenda.horario, dia: agenda.dia }),
    disponivel,
    ultimoEnvioEm: agenda.ultimoEnvioEm,
  };
}

@Injectable()
export class AgenteAssinaturasService {
  constructor(
    private readonly repo: AgenteAssinaturasRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(usuario: Autenticado): Promise<Assinaturas> {
    const dono = donoDasAssinaturas(usuario);
    const [contato, linhas] = await Promise.all([
      this.repo.contato(dono),
      this.repo.doUsuario(dono),
    ]);
    if (!contato) throw new NotFoundException('Usuário não encontrado ou inativo.');
    const disponiveis = new Set(tiposResumoDoPapel(usuario.papeis));
    const porTipo = new Map(linhas.map((l) => [l.tipo, l]));
    // o que o papel permite e o que ficou ligado de antes (para poder desligar)
    const tipos = TIPOS_RESUMO.filter((t) => disponiveis.has(t) || porTipo.get(t)?.ativo);
    return {
      whatsapp: contato,
      assinaturas: tipos.map((t) => apresentar(t, porTipo.get(t), disponiveis.has(t))),
    };
  }

  async alterar(dados: AlterarAssinaturas, usuario: Autenticado): Promise<Assinaturas> {
    const dono = donoDasAssinaturas(usuario);
    const disponiveis = new Set(tiposResumoDoPapel(usuario.papeis));
    if (dados.itens.some((i) => i.ativo && !disponiveis.has(i.tipo))) {
      throw new ForbiddenException(MSG_TIPO_INDISPONIVEL);
    }
    if (!(await this.repo.contato(dono))) {
      throw new NotFoundException('Usuário não encontrado ou inativo.');
    }
    const atuais = new Map((await this.repo.doUsuario(dono)).map((l) => [l.tipo, l]));
    const gravar: GravarAssinatura[] = dados.itens.map((i) => {
      const base = atuais.get(i.tipo) ?? AGENDA_PADRAO_RESUMO[i.tipo];
      return {
        tipo: i.tipo,
        ativo: i.ativo,
        horario: i.horario ?? base.horario,
        dia: i.dia === undefined ? base.dia : i.dia,
      };
    });
    const mudaram = gravar.filter((g) => {
      const a = atuais.get(g.tipo);
      // sem linha e desligado: nada a gravar ("parar resumos" com o que nunca foi ligado)
      if (!a) return g.ativo;
      return a.ativo !== g.ativo || a.horario !== g.horario || a.dia !== g.dia;
    });
    if (!mudaram.length) return this.listar(usuario);
    await this.repo.salvar(dono, mudaram);
    for (const g of mudaram) {
      await this.auditoria.registrar({
        atorId: atorId(usuario),
        acao: 'agente_assinatura.alterada',
        entidade: 'usuario',
        entidadeId: dono,
        dados: {
          tipo: g.tipo,
          ativo: g.ativo,
          horario: g.horario,
          dia: g.dia,
          antes: atuais.get(g.tipo)?.ativo ?? false,
          canal: canal(usuario),
        },
      });
    }
    return this.listar(usuario);
  }
}
