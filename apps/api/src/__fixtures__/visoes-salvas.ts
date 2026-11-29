import type { ConfigVisao } from '@frota/domain';
import { VisoesSalvasRepositorio } from '../visoes-salvas/visoes-salvas.repositorio';
import type { VisaoSalva } from '../visoes-salvas/visoes-salvas.schema';

export const CONFIG_VISAO: ConfigVisao = {
  versao: 1,
  indicador: 'gasto',
  grafico: 'barras',
  linhas: 'mes',
  colunas: 'categoria',
  filtros: { categoria: ['combustivel'] },
  periodo: { de: '2025-01', ate: '2025-12' },
};

/** Repositório em memória das visões salvas (por dono). */
export class VisoesSalvasRepositorioFalso extends VisoesSalvasRepositorio {
  readonly linhas: (VisaoSalva & { usuarioId: string })[] = [];
  private seq = 0;
  private relogio = Date.parse('2026-01-01T12:00:00Z');

  private tique() {
    this.relogio += 1000;
    return new Date(this.relogio);
  }

  private semDono({ usuarioId: _, ...v }: VisaoSalva & { usuarioId: string }): VisaoSalva {
    return v;
  }

  async listar(usuarioId: string) {
    return this.linhas
      .filter((v) => v.usuarioId === usuarioId)
      .sort((a, b) => b.atualizadoEm.getTime() - a.atualizadoEm.getTime())
      .map((v) => this.semDono(v));
  }

  async porId(usuarioId: string, id: string) {
    const v = this.linhas.find((x) => x.usuarioId === usuarioId && x.id === id);
    return v ? this.semDono(v) : null;
  }

  async contar(usuarioId: string) {
    return this.linhas.filter((v) => v.usuarioId === usuarioId).length;
  }

  async nomeEmUso(usuarioId: string, nome: string, excetoId?: string) {
    return this.linhas.some(
      (v) =>
        v.usuarioId === usuarioId &&
        v.id !== excetoId &&
        v.nome.toLowerCase() === nome.toLowerCase(),
    );
  }

  async criar(usuarioId: string, nome: string, config: ConfigVisao) {
    const agora = this.tique();
    this.seq++;
    const v = {
      id: `00000000-0000-4000-9000-${String(this.seq).padStart(12, '0')}`,
      usuarioId,
      nome,
      config,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    this.linhas.push(v);
    return this.semDono(v);
  }

  async atualizar(usuarioId: string, id: string, dados: { nome?: string; config?: ConfigVisao }) {
    const v = this.linhas.find((x) => x.usuarioId === usuarioId && x.id === id);
    if (!v) return null;
    if (dados.nome !== undefined) v.nome = dados.nome;
    if (dados.config !== undefined) v.config = dados.config;
    v.atualizadoEm = this.tique();
    return this.semDono(v);
  }

  async apagar(usuarioId: string, id: string) {
    const i = this.linhas.findIndex((x) => x.usuarioId === usuarioId && x.id === id);
    if (i < 0) return false;
    this.linhas.splice(i, 1);
    return true;
  }
}
