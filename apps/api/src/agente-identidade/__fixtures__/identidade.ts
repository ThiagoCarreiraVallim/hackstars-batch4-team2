// Dublê do repositório de identidade do agente (#100). Números e nomes SIMULADOS.
import {
  AgenteIdentidadeRepositorio,
  type CondutorIdentidade,
  type UsuarioIdentidade,
} from '../agente-identidade.repositorio';

const id = (n: number) => `ab000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const IDS = {
  diretora: id(1),
  gestora: id(2),
  suspenso: id(3),
  condutorJoao: id(10),
  condutorGestora: id(11),
} as const;

interface UsuarioFalso extends UsuarioIdentidade {
  telefone: string | null;
  ativo: boolean;
}
interface CondutorFalso extends CondutorIdentidade {
  telefones: string[];
  ativo: boolean;
}

/**
 * Diretora: só usuário (sem cadastro de condutor). João: só condutor. Gestora: usuário ligado
 * ao cadastro, achada pelo telefone do cadastro. Suspenso: usuário inativo.
 */
export class AgenteIdentidadeRepositorioFalso extends AgenteIdentidadeRepositorio {
  readonly usuarios: UsuarioFalso[] = [
    {
      id: IDS.diretora,
      logtoId: 'sub-diretora',
      nome: 'Helena Prado',
      papeis: ['diretoria', 'outro-app'],
      condutorId: null,
      consentimentoEm: null,
      telefone: '5566999990090',
      ativo: true,
    },
    {
      id: IDS.gestora,
      logtoId: 'sub-gestora',
      nome: 'Ana Souza',
      papeis: ['gestor_filial'],
      condutorId: IDS.condutorGestora,
      consentimentoEm: new Date('2026-11-20T12:00:00Z'),
      telefone: null,
      ativo: true,
    },
    {
      id: IDS.suspenso,
      logtoId: 'sub-suspenso',
      nome: 'Rui',
      papeis: ['financeiro'],
      condutorId: null,
      consentimentoEm: null,
      telefone: '5566999990091',
      ativo: false,
    },
  ];
  readonly condutores: CondutorFalso[] = [
    {
      id: IDS.condutorJoao,
      nome: 'João da Silva',
      papel: 'condutor',
      telefones: ['+5566999990001'],
      ativo: true,
    },
    {
      id: IDS.condutorGestora,
      nome: 'Ana Souza',
      papel: 'gestor_filial',
      telefones: ['+5566999990004'],
      ativo: true,
    },
  ];

  private publico = ({ telefone: _t, ativo: _a, ...u }: UsuarioFalso): UsuarioIdentidade => ({
    ...u,
  });

  async usuariosPorTelefone(digitos: string[]) {
    return this.usuarios
      .filter((u) => u.ativo && u.telefone && digitos.includes(u.telefone))
      .map(this.publico);
  }

  async usuariosDoCondutor(condutorId: string) {
    return this.usuarios.filter((u) => u.ativo && u.condutorId === condutorId).map(this.publico);
  }

  async usuario(usuarioId: string) {
    const u = this.usuarios.find((x) => x.id === usuarioId && x.ativo);
    return u ? this.publico(u) : null;
  }

  async condutorPorTelefones(e164: string[]) {
    const c = this.condutores.find((x) => x.ativo && x.telefones.some((t) => e164.includes(t)));
    return c ? { id: c.id, nome: c.nome, papel: c.papel } : null;
  }

  async condutor(condutorId: string) {
    const c = this.condutores.find((x) => x.id === condutorId && x.ativo);
    return c ? { id: c.id, nome: c.nome, papel: c.papel } : null;
  }

  async definirConsentimento(usuarioId: string, quando: Date | null) {
    const u = this.usuarios.find((x) => x.id === usuarioId);
    if (u) u.consentimentoEm = quando;
  }
}
