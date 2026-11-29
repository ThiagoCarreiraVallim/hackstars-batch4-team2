// Erro de ferramenta vira resultado `isError` com categoria e dica, para o modelo se corrigir
// sozinho (nó `refletir` do grafo, #101). Mesmas categorias do `mcp-error.ts` do Fatia.
import { HttpException } from '@nestjs/common';
import { ZodError } from 'zod';
import { paraSnake } from '../comum/caixa';

export type CategoriaErro =
  'INVALID_INPUT' | 'NOT_FOUND' | 'CONFLICT' | 'UNAUTHORIZED' | 'RATE_LIMITED' | 'INTERNAL';

const DICA: Record<CategoriaErro, string> = {
  INVALID_INPUT: 'Corrija os argumentos indicados e chame a ferramenta de novo.',
  NOT_FOUND:
    'Não existe ou está fora da área desta pessoa. Confira o id com buscar_veiculo ou opcoes_filtro.',
  CONFLICT: 'A operação conflita com o estado atual. Leia o dado de novo antes de repetir.',
  UNAUTHORIZED: 'Esta pessoa não tem permissão para esta consulta. Explique isso a ela.',
  RATE_LIMITED: 'Limite de 60 consultas por minuto. Espere um pouco antes de tentar de novo.',
  INTERNAL: 'Erro inesperado no servidor. Não repita automaticamente; avise a pessoa.',
};

const POR_STATUS: Record<number, CategoriaErro> = {
  400: 'INVALID_INPUT',
  401: 'UNAUTHORIZED',
  403: 'UNAUTHORIZED',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'INVALID_INPUT',
  429: 'RATE_LIMITED',
};

function mensagemHttp(erro: HttpException): string {
  const r = erro.getResponse();
  if (typeof r === 'string') return r;
  const { message } = (r ?? {}) as { message?: unknown };
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : erro.message;
}

export function categorizar(erro: unknown): { categoria: CategoriaErro; mensagem: string } {
  if (erro instanceof ZodError) {
    const mensagem = erro.issues
      .map((i) => {
        const campo = i.path.map((p) => (typeof p === 'string' ? paraSnake(p) : String(p)));
        return `${campo.join('.') || '(argumentos)'}: ${i.message}`;
      })
      .join('; ');
    return { categoria: 'INVALID_INPUT', mensagem };
  }
  if (erro instanceof HttpException) {
    const categoria = POR_STATUS[erro.getStatus()] ?? 'INTERNAL';
    return {
      categoria,
      mensagem: categoria === 'INTERNAL' ? 'Falha ao consultar.' : mensagemHttp(erro),
    };
  }
  // `resolverRecorte` (metas, nota, diretoria) avisa o período longo demais com RangeError
  if (erro instanceof RangeError) return { categoria: 'INVALID_INPUT', mensagem: erro.message };
  return { categoria: 'INTERNAL', mensagem: 'Falha ao consultar.' };
}

export function textoErro(categoria: CategoriaErro, mensagem: string): string {
  return `[${categoria}] ${mensagem}\n${DICA[categoria]}`;
}
