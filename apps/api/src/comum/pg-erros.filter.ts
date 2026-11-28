// Erros do Postgres viram respostas HTTP legíveis em vez de 500.
import { Catch, HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';

const MAPA: Record<string, { status: number; mensagem: string }> = {
  '23505': { status: HttpStatus.CONFLICT, mensagem: 'Registro duplicado.' },
  '23503': { status: HttpStatus.BAD_REQUEST, mensagem: 'Referência inexistente.' },
  '23502': { status: HttpStatus.BAD_REQUEST, mensagem: 'Campo obrigatório ausente.' },
  '22P02': { status: HttpStatus.BAD_REQUEST, mensagem: 'Valor em formato inválido.' },
};

interface ErroPg {
  code?: string;
  detail?: string;
  constraint_name?: string;
}

/** O Drizzle embrulha o erro do driver em `cause`. */
export function erroPostgres(erro: unknown): ErroPg | null {
  let atual: unknown = erro;
  for (let i = 0; i < 3 && atual && typeof atual === 'object'; i++) {
    const codigo = (atual as ErroPg).code;
    if (typeof codigo === 'string' && codigo in MAPA) return atual as ErroPg;
    atual = (atual as { cause?: unknown }).cause;
  }
  return null;
}

@Catch()
export class PgErrosFilter extends BaseExceptionFilter {
  override catch(erro: unknown, host: ArgumentsHost) {
    const pg = erroPostgres(erro);
    if (!pg) return super.catch(erro, host); // não é do banco: tratamento padrão do Nest
    const { status, mensagem } = MAPA[pg.code!]!;
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, message: mensagem, restricao: pg.constraint_name ?? null });
  }
}
