import { randomUUID } from 'node:crypto';
import {
  PessoasRepositorio,
  type FichaLinha,
  type LinhaPessoa,
} from '../pessoas/pessoas.repositorio';
import type { AtualizarTelefone, NovoTelefone, TelefoneResposta } from '../pessoas/pessoas.schema';
import { THIAGO } from './cenario';

/** Thiago com dois telefones: o principal e um segundo (SIMULADOS). */
export const TELEFONE_EXTRA_THIAGO = '+5566999990044';

export class PessoasRepositorioFalso extends PessoasRepositorio {
  readonly telefonesLista: TelefoneResposta[];

  constructor(public linhas: LinhaPessoa[] = [structuredClone(THIAGO)]) {
    super();
    const criadoEm = new Date('2026-11-01T12:00:00Z');
    this.telefonesLista = linhas.flatMap((p) =>
      p.telefone
        ? [
            {
              id: randomUUID(),
              pessoaId: p.id,
              telefone: `+${p.telefone}`,
              principal: true,
              verificado: false,
              criadoEm,
            },
          ]
        : [],
    );
    if (linhas[0]?.id === THIAGO.id) {
      this.telefonesLista.push({
        id: randomUUID(),
        pessoaId: THIAGO.id,
        telefone: TELEFONE_EXTRA_THIAGO,
        principal: false,
        verificado: true,
        criadoEm,
      });
    }
  }

  async porTelefones(telefones: string[]) {
    for (const t of this.telefonesLista) {
      const pessoa = this.linhas.find((p) => p.id === t.pessoaId && p.ativo);
      if (pessoa && telefones.includes(t.telefone)) return { pessoa, telefone: t.telefone };
    }
    return null;
  }

  async existe(pessoaId: string) {
    return this.linhas.some((p) => p.id === pessoaId);
  }

  async pessoa(pessoaId: string) {
    return this.linhas.find((p) => p.id === pessoaId) ?? null;
  }

  async telefones(pessoaId: string) {
    return this.telefonesLista
      .filter((t) => t.pessoaId === pessoaId)
      .sort((a, b) => Number(b.principal) - Number(a.principal));
  }

  private tornarPrincipal(pessoaId: string, id: string) {
    for (const t of this.telefonesLista) if (t.pessoaId === pessoaId) t.principal = t.id === id;
  }

  async adicionarTelefone(pessoaId: string, d: NovoTelefone, agora: Date) {
    if (this.telefonesLista.some((t) => t.telefone === d.telefone)) {
      throw { code: '23505', constraint_name: 'telefones_pessoa_telefone_unique' };
    }
    const novo: TelefoneResposta = {
      id: randomUUID(),
      pessoaId,
      telefone: d.telefone,
      principal: false,
      verificado: d.verificado,
      criadoEm: agora,
    };
    this.telefonesLista.push(novo);
    if (d.principal || !this.telefonesLista.some((t) => t.pessoaId === pessoaId && t.principal)) {
      this.tornarPrincipal(pessoaId, novo.id);
    }
    return { ...novo };
  }

  async atualizarTelefone(pessoaId: string, telefoneId: string, d: AtualizarTelefone) {
    const t = this.telefonesLista.find((x) => x.id === telefoneId && x.pessoaId === pessoaId);
    if (!t) return null;
    if (d.verificado !== undefined) t.verificado = d.verificado;
    if (d.principal) this.tornarPrincipal(pessoaId, telefoneId);
    return { ...t };
  }

  async removerTelefone(pessoaId: string, telefoneId: string) {
    const i = this.telefonesLista.findIndex(
      (t) => t.id === telefoneId && t.pessoaId === pessoaId && !t.principal,
    );
    if (i < 0) return false;
    this.telefonesLista.splice(i, 1);
    return true;
  }

  /** Veículos e posse aberta da ficha (por pessoa); o resto vem das linhas. */
  readonly extrasFicha = new Map<string, Pick<FichaLinha, 'veiculos' | 'posseAtual'>>();

  async ficha(pessoaId: string): Promise<FichaLinha | null> {
    const pessoa = this.linhas.find((p) => p.id === pessoaId);
    if (!pessoa) return null;
    return {
      pessoa,
      filial: 'Sinop',
      departamento: null,
      telefones: await this.telefones(pessoaId),
      veiculos: [],
      posseAtual: null,
      ...this.extrasFicha.get(pessoaId),
    };
  }
}
