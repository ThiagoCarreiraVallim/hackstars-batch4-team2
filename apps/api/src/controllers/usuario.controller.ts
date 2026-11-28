import { ROLES } from '@frota/auth';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { HttpError } from '../lib/errors';
import type { Ator } from '../middlewares/auth.middleware';
import type { UsuarioService } from '../services/usuario.service';

const papeis = z.array(z.enum(ROLES));
const senha = z.string().min(8, 'A senha precisa de 8+ caracteres').max(128);

const listaSchema = z.object({
  busca: z.string().trim().max(100).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(20),
});
const idSchema = z.object({ id: z.string().min(1).max(64) });
export const criarSchema = z.object({
  username: z
    .string()
    .regex(/^[A-Za-z_]\w*$/, 'Use letras, números e _; não comece com número')
    .max(60),
  nome: z.string().trim().min(1).max(100),
  email: z.email().optional(),
  senha,
  papeis: papeis.default([]),
});
export const atualizarSchema = z
  .object({
    nome: z.string().trim().min(1).max(100),
    email: z.email().nullable(),
    senha,
    suspenso: z.boolean(),
    papeis,
  })
  .partial();

function validar<T>(schema: z.ZodType<T>, dados: unknown): T {
  const r = schema.safeParse(dados);
  if (!r.success) {
    const detalhe = r.error.issues.map((i) => `${i.path.join('.') || 'corpo'}: ${i.message}`);
    throw new HttpError(400, detalhe.join('; '));
  }
  return r.data;
}

const ator = (res: Response) => (res.locals.ator as Ator).sub;

/** Camada HTTP dos usuários: valida a entrada e delega ao service. */
export class UsuarioController {
  constructor(
    private readonly service: Pick<
      UsuarioService,
      'listar' | 'buscarPorId' | 'criar' | 'atualizar' | 'excluir'
    >,
  ) {}

  listar = async (req: Request, res: Response): Promise<void> => {
    res.json(await this.service.listar(validar(listaSchema, req.query)));
  };

  buscarPorId = async (req: Request, res: Response): Promise<void> => {
    const { id } = validar(idSchema, req.params);
    res.json(await this.service.buscarPorId(id));
  };

  criar = async (req: Request, res: Response): Promise<void> => {
    const usuario = await this.service.criar(validar(criarSchema, req.body), ator(res));
    res.status(201).json(usuario);
  };

  atualizar = async (req: Request, res: Response): Promise<void> => {
    const { id } = validar(idSchema, req.params);
    res.json(await this.service.atualizar(id, validar(atualizarSchema, req.body), ator(res)));
  };

  excluir = async (req: Request, res: Response): Promise<void> => {
    const { id } = validar(idSchema, req.params);
    await this.service.excluir(id, ator(res));
    res.status(204).end();
  };
}
