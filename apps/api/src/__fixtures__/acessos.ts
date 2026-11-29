// Dublês do login por celular (#56): repositório em memória e um Logto falso via `fetch`
// injetado no LogtoManagement (como em logto-management.test.ts). Dados simulados.
import { vi } from 'vitest';
import {
  AcessosRepositorio,
  type FiltroAcessos,
  type PessoaAcesso,
} from '../acessos/acessos.repositorio';
import { LogtoManagement, type UsuarioLogto } from '../auth/logto-management';
import { configTeste } from './config';

export const FILIAL_A = 'f0000000-0000-4000-8000-00000000000a';
export const FILIAL_B = 'f0000000-0000-4000-8000-00000000000b';

export function pessoa(extra: Partial<PessoaAcesso> & { pessoaId: string }): PessoaAcesso {
  return {
    nome: 'Pessoa Simulada',
    papel: 'condutor',
    filialId: FILIAL_A,
    departamento: 'Serviços',
    ativo: true,
    cadastroBloqueado: false,
    telefones: ['+5565999990001'],
    usuarioId: null,
    logtoId: null,
    trocarSenha: false,
    bloqueadoAte: null,
    ultimoAcessoEm: null,
    ...extra,
  };
}

export class AcessosRepositorioFalso extends AcessosRepositorio {
  pessoas: PessoaAcesso[] = [];
  filtros: FiltroAcessos[] = [];

  async pessoaPorTelefones(telefones: string[]) {
    return this.pessoas.find((p) => p.telefones.some((t) => telefones.includes(t))) ?? null;
  }
  async pessoa(id: string) {
    return this.pessoas.find((p) => p.pessoaId === id) ?? null;
  }
  async listar(f: FiltroAcessos) {
    this.filtros.push(f);
    const itens = this.pessoas.filter(
      (p) =>
        p.pessoaId === f.incluirPessoaId ||
        ((!f.filialIds || f.filialIds.includes(p.filialId)) &&
          (!f.papeis || f.papeis.includes(p.papel))),
    );
    return { itens, total: itens.length };
  }
  async marcarReset(logtoId: string) {
    const p = this.porLogto(logtoId);
    if (p) Object.assign(p, { trocarSenha: true, bloqueadoAte: null });
  }
  async marcarSenhaTrocada(logtoId: string) {
    const p = this.porLogto(logtoId);
    if (p) p.trocarSenha = false;
  }
  async registrarLogin(logtoId: string, quando: Date) {
    const p = this.porLogto(logtoId);
    if (!p) return null;
    p.ultimoAcessoEm = quando;
    return p.usuarioId;
  }
  async registrarBloqueio(condutorId: string, ate: Date) {
    const p = this.pessoas.find((x) => x.pessoaId === condutorId);
    if (!p) return null;
    p.bloqueadoAte = ate;
    return p.usuarioId;
  }
  private porLogto(logtoId: string) {
    return this.pessoas.find((p) => p.logtoId === logtoId);
  }
}

/** Logto em memória: usuários, senhas, papéis, política e sentinel. */
export class LogtoFalso {
  usuarios: (UsuarioLogto & { senha?: string; customData?: unknown })[] = [];
  desbloqueados: string[][] = [];
  papeisAtribuidos: [string, string[]][] = [];
  /** Papéis do tenant (GET /api/roles). */
  catalogo = [{ id: 'r-condutor', name: 'condutor' }];
  /** Ids de papéis removidos (DELETE /users/:id/roles/:roleId). */
  removidos: string[] = [];
  /** Códigos que o check-password devolve (vazio = aceita). */
  politicaRecusa: string[] = [];
  /** Status do sentinel-activities/delete. */
  statusDesbloqueio = 204;
  telefoneEmUso = false;

  readonly fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(url));
    const metodo = init?.method ?? 'GET';
    const corpo = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    return this.responder(metodo, u, corpo);
  });

  readonly management = new LogtoManagement(
    configTeste({
      LOGTO_M2M_APP_ID: 'app',
      LOGTO_M2M_APP_SECRET: 'segredo',
    }),
    this.fetch as unknown as typeof fetch,
  );

  private responder(metodo: string, u: URL, corpo: Record<string, unknown> | undefined) {
    const json = (dados: unknown, status = 200) =>
      new Response(JSON.stringify(dados), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    const vazio = (status = 204) => new Response(null, { status });
    const p = u.pathname;
    if (p === '/oidc/token') return json({ access_token: 'tk', expires_in: 3600 });
    if (p === '/api/users' && metodo === 'GET') {
      const busca = (u.searchParams.get('search') ?? '').replace(/%/g, '');
      return json(this.usuarios.filter((x) => (x.username ?? '').includes(busca)));
    }
    if (p === '/api/users' && metodo === 'POST') {
      if (corpo?.primaryPhone && this.telefoneEmUso) {
        return json({ code: 'user.phone_already_in_use', message: 'phone' }, 422);
      }
      const novo = {
        id: `logto-${this.usuarios.length + 1}`,
        username: String(corpo?.username),
        name: String(corpo?.name),
        primaryEmail: null,
        primaryPhone: (corpo?.primaryPhone as string | undefined) ?? null,
        senha: String(corpo?.password),
        customData: corpo?.customData,
      };
      this.usuarios.push(novo);
      return json(novo);
    }
    if (p === '/api/roles') return json(this.catalogo);
    if (p === '/api/sign-in-exp/default/check-password') {
      return this.politicaRecusa.length
        ? json({ result: false, issues: this.politicaRecusa.map((code) => ({ code })) })
        : json({ result: true });
    }
    if (p === '/api/sentinel-activities/delete') {
      this.desbloqueados.push(corpo?.targets as string[]);
      return vazio(this.statusDesbloqueio);
    }
    const m = /^\/api\/users\/([^/]+)(\/.*)?$/.exec(p);
    const alvo = m ? this.usuarios.find((x) => x.id === decodeURIComponent(m[1]!)) : undefined;
    if (!alvo) return json({}, 404);
    const resto = m![2] ?? '';
    if (resto === '' && metodo === 'GET') return json(alvo);
    if (resto === '/roles' && metodo === 'GET') {
      const ids = this.papeisAtribuidos.filter(([u]) => u === alvo.id).flatMap(([, r]) => r);
      return json(
        this.catalogo.filter((r) => ids.includes(r.id) && !this.removidos.includes(r.id)),
      );
    }
    if (resto.startsWith('/roles/') && metodo === 'DELETE') {
      this.removidos.push(decodeURIComponent(resto.slice('/roles/'.length)));
      return vazio();
    }
    if (resto === '/roles' && metodo === 'POST') {
      this.papeisAtribuidos.push([alvo.id, corpo?.roleIds as string[]]);
      return vazio(201);
    }
    if (resto === '/password' && metodo === 'PATCH') {
      alvo.senha = String(corpo?.password);
      return json(alvo);
    }
    if (resto === '/password/verify') return vazio(alvo.senha === corpo?.password ? 204 : 422);
    return json({}, 404);
  }
}
