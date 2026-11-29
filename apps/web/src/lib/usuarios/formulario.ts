import { ROLES } from '@frota/auth';
import { normalizarTelefoneE164 } from '@frota/domain';
import { z } from 'zod';
import { lerSetores, validarSetores } from '../departamentos/formulario';
import type { AlteracaoUsuarioDados, NovoUsuarioDados } from './api';

export type Erros = Record<string, string>;

/** `setores`: ids dos setores do gestor de filial (C4); null quando não é gestor de filial. */
export type Resultado<T> =
  { ok: true; dados: T; setores: string[] | null } | { ok: false; erros: Erros };

const texto = (formData: FormData, nome: string) => String(formData.get(nome) ?? '').trim();

const campos = {
  nome: z.string().min(1, 'Informe o nome').max(100, 'Máximo de 100 caracteres'),
  email: z.union([z.literal(''), z.email('E-mail inválido')]),
  papeis: z.array(z.enum(ROLES)),
  /** WhatsApp do agente (#100): vazio = sem número (no editar, mantém o atual). */
  telefone: z.string().transform((v, ctx) => {
    if (!v) return '';
    const e164 = normalizarTelefoneE164(v);
    if (e164) return e164;
    ctx.addIssue({ code: 'custom', message: 'WhatsApp inválido: use DDD + número' });
    return z.NEVER;
  }),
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
    telefone: texto(formData, 'telefone'),
    papeis: formData.getAll('papeis').map(String),
  };
}

/** Gestor de filial precisa de pelo menos um setor (`departamentos`). */
function lerSetoresDoGestor(formData: FormData, papeis: string[]) {
  const setores = lerSetores(formData);
  const erro = validarSetores(papeis, setores);
  return { erro, setores: papeis.includes('gestor_filial') ? setores : null };
}

export function lerNovoUsuario(formData: FormData): Resultado<NovoUsuarioDados> {
  const bruto = {
    username: texto(formData, 'username'),
    ...lerComuns(formData),
    senha: String(formData.get('senha') ?? ''),
  };
  const r = criarSchema.safeParse(bruto);
  const setores = lerSetoresDoGestor(formData, bruto.papeis);
  if (!r.success || setores.erro) {
    return {
      ok: false,
      erros: {
        ...(r.success ? {} : erros(r.error)),
        ...(setores.erro && { departamentos: setores.erro }),
      },
    };
  }
  const { email, telefone, ...resto } = r.data;
  return {
    ok: true,
    dados: { ...resto, ...(email ? { email } : {}), ...(telefone ? { telefone } : {}) },
    setores: setores.setores,
  };
}

export function lerAlteracaoUsuario(formData: FormData): Resultado<AlteracaoUsuarioDados> {
  const bruto = { ...lerComuns(formData), senha: String(formData.get('senha') ?? '') };
  const r = editarSchema.safeParse(bruto);
  const setores = lerSetoresDoGestor(formData, bruto.papeis);
  if (!r.success || setores.erro) {
    return {
      ok: false,
      erros: {
        ...(r.success ? {} : erros(r.error)),
        ...(setores.erro && { departamentos: setores.erro }),
      },
    };
  }
  const { email, senha, telefone, ...resto } = r.data;
  // WhatsApp: vazio mantém o atual; a caixa "remover" apaga
  const removerTelefone = formData.get('remover_telefone') === 'on';
  return {
    ok: true,
    setores: setores.setores,
    dados: {
      ...resto,
      email: email || null,
      ...(telefone ? { telefone } : removerTelefone ? { telefone: null } : {}),
      suspenso: formData.get('suspenso') === 'on',
      ...(senha ? { senha } : {}),
    },
  };
}
