// Regras de formulário dos departamentos e dos setores do gestor (sem I/O): a Server Action
// valida aqui antes de chamar a API, que valida de novo.
import { normalizarNomeDepartamento } from '@frota/domain';
import { z } from 'zod';

export const MSG_NOME = 'O nome do departamento tem de 2 a 60 caracteres.';
export const MSG_DUPLICADO = 'Já existe um departamento com esse nome.';
export const MSG_SEM_SETOR = 'Escolha pelo menos um setor.';
export const HINT_SETORES =
  'O gestor só vê veículos, pessoas, gastos e metas dos setores marcados.';

const nomeSchema = z
  .string()
  .transform(normalizarNomeDepartamento)
  .pipe(z.string().min(2, MSG_NOME).max(60, MSG_NOME));

export type LeituraNome = { ok: true; nome: string } | { ok: false; erro: string };

export function lerNomeDepartamento(valor: unknown): LeituraNome {
  const r = nomeSchema.safeParse(typeof valor === 'string' ? valor : '');
  return r.success ? { ok: true, nome: r.data } : { ok: false, erro: MSG_NOME };
}

/** Ids dos setores marcados (`name="departamentos"`), sem repetição. */
export function lerSetores(formData: FormData, campo = 'departamentos'): string[] {
  return [...new Set(formData.getAll(campo).map(String).filter(Boolean))];
}

/** Gestor de filial precisa de pelo menos um setor. */
export function validarSetores(papeis: string[], setores: string[]): string | null {
  return papeis.includes('gestor_filial') && setores.length === 0 ? MSG_SEM_SETOR : null;
}

export function mensagemDescontinuar(nome: string, pessoas: number, veiculos: number): string {
  return (
    `O departamento "${nome}" tem ${pessoas} pessoa(s) e ${veiculos} veículo(s). ` +
    'Descontinuar mesmo assim? Eles continuam no histórico, mas o departamento sai das ' +
    'listas e dos novos cadastros.'
  );
}
