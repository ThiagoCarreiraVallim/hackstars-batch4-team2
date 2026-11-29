// Dublê do repositório de assinaturas (#104). Telefones e pessoas SIMULADOS.
import {
  AgenteAssinaturasRepositorio,
  type AssinaturaParaEnvio,
  type ContatoWhatsapp,
  type GravarAssinatura,
  type LinhaAssinatura,
} from '../agente-assinaturas.repositorio';

interface UsuarioFalso extends ContatoWhatsapp {
  telefoneNumero: string | null;
  papeis: string[];
  ativo: boolean;
}

interface LinhaFalsa extends LinhaAssinatura {
  usuarioId: string;
}

export class AgenteAssinaturasRepositorioFalso extends AgenteAssinaturasRepositorio {
  readonly usuarios = new Map<string, UsuarioFalso>();
  readonly linhas: LinhaFalsa[] = [];
  reservas = 0;
  desfeitas = 0;

  usuario(
    id: string,
    dados: Partial<UsuarioFalso> & { papeis: string[] },
  ): AgenteAssinaturasRepositorioFalso {
    this.usuarios.set(id, {
      telefone: true,
      consentimento: true,
      telefoneNumero: '5566999990004',
      ativo: true,
      ...dados,
    });
    return this;
  }

  async doUsuario(usuarioId: string) {
    return this.linhas
      .filter((l) => l.usuarioId === usuarioId)
      .map(({ usuarioId: _, ...l }) => ({ ...l }));
  }

  async contato(usuarioId: string) {
    const u = this.usuarios.get(usuarioId);
    return u?.ativo ? { telefone: u.telefone, consentimento: u.consentimento } : null;
  }

  async salvar(usuarioId: string, itens: GravarAssinatura[]) {
    for (const i of itens) {
      const l = this.linhas.find((x) => x.usuarioId === usuarioId && x.tipo === i.tipo);
      if (l) Object.assign(l, i);
      else {
        this.linhas.push({
          id: `as-${this.linhas.length + 1}`,
          usuarioId,
          ultimoEnvioEm: null,
          ...i,
        });
      }
    }
  }

  async paraEnvio(): Promise<AssinaturaParaEnvio[]> {
    return this.linhas.flatMap((l) => {
      const u = this.usuarios.get(l.usuarioId);
      if (!l.ativo || !u?.ativo || !u.consentimento || !u.telefoneNumero) return [];
      return [{ ...l, telefone: u.telefoneNumero, papeis: u.papeis }];
    });
  }

  async reservarEnvio(id: string, agendado: Date, agora: Date) {
    const l = this.linhas.find((x) => x.id === id);
    if (!l?.ativo || (l.ultimoEnvioEm && l.ultimoEnvioEm >= agendado)) return false;
    l.ultimoEnvioEm = agora;
    this.reservas++;
    return true;
  }

  async desfazerEnvio(id: string, reservadoEm: Date, anterior: Date | null) {
    const l = this.linhas.find((x) => x.id === id);
    if (l?.ultimoEnvioEm?.getTime() === reservadoEm.getTime()) {
      l.ultimoEnvioEm = anterior;
      this.desfeitas++;
    }
  }
}
