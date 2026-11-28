import { ROLES } from '@frota/auth';
import { z } from 'zod';
import type { AlteracaoUsuarioDados, NovoUsuarioDados } from './api';

export type Erros = Record<string, string>;

export type Resultado<T> = { ok: true; dados: T } | { ok: false; erros: Erros };

const texto = (formData: FormData, nome: string) => String(formData.get(nome) ?? '').trim();

const campos = {
  nome: z.string().min(1, 'Informe o nome').max(100, 'Máximo de 100 caracteres'),
  email: z.union([z.literal(''), z.email('E-mail inválido')]),
  papeis: z.array(z.enum(ROLES)),
};

const criarSchema = z.object({
  username: z
    .string()
    .min(3, 'Mínimo de 3 caracteres')
    .max(60, 'Máximo de 60 caracteres')
    .regex(/^[A-Za-z_]\w*$/, 'Use letras, números e _; não comece com número'),
  ...campos,
  senha: z.string().min(8, 'A senha precisa de 8+ caracteres').max(128),
});

const editarSchema = z.object({
  ...campos,
  senha: z.union([z.literal(''), z.string().min(8, 'A senha precisa de 8+ caracteres').max(128)]),
});

function erros(error: z.ZodError): Erros {
  const out: Erros = {};
  for (const issue of error.issues) {
    const chave = String(issue.path[0] ?? 'form');
    out[chave] ??= issue.message;
  }
  return out;
}

function lerComuns(formData: FormData) {
  return {
    nome: texto(formData, 'nome'),
    email: texto(formData, 'email'),
    papeis: formData.getAll('papeis').map(String),
  };
}

export function lerNovoUsuario(formData: FormData): Resultado<NovoUsuarioDados> {
  const bruto = {
    username: texto(formData, 'username'),
    ...lerComuns(formData),
    senha: String(formData.get('senha') ?? ''),
  };
  const r = criarSchema.safeParse(bruto);
  if (!r.success) return { ok: false, erros: erros(r.error) };
  const { email, ...resto } = r.data;
  return { ok: true, dados: { ...resto, ...(email ? { email } : {}) } };
}

export function lerAlteracaoUsuario(formData: FormData): Resultado<AlteracaoUsuarioDados> {
  const bruto = { ...lerComuns(formData), senha: String(formData.get('senha') ?? '') };
  const r = editarSchema.safeParse(bruto);
  if (!r.success) return { ok: false, erros: erros(r.error) };
  const { email, senha, ...resto } = r.data;
  return {
    ok: true,
    dados: {
      ...resto,
      email: email || null,
      suspenso: formData.get('suspenso') === 'on',
      ...(senha ? { senha } : {}),
    },
  };
}
