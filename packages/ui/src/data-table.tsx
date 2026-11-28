import type { ReactNode } from 'react';
import { cx } from './cx';

export interface Coluna<T> {
  chave: string;
  titulo: ReactNode;
  render: (linha: T) => ReactNode;
  alinhar?: 'esquerda' | 'direita';
  className?: string;
}

export interface DataTableProps<T> {
  colunas: Coluna<T>[];
  linhas: T[];
  chaveLinha: (linha: T) => string;
  /** Legenda acessível da tabela (pode ficar visualmente escondida). */
  legenda: string;
  legendaVisivel?: boolean;
  vazio?: ReactNode;
  className?: string;
}

/** Tabela simples e acessível (cabeçalho com `scope="col"`, legenda obrigatória). */
export function DataTable<T>({
  colunas,
  linhas,
  chaveLinha,
  legenda,
  legendaVisivel = false,
  vazio = 'Nenhum registro.',
  className,
}: DataTableProps<T>) {
  return (
    <div className={cx('overflow-x-auto', className)}>
      <table className="w-full border-collapse text-sm">
        <caption
          className={cx('text-left', legendaVisivel ? 'mb-2 font-semibold text-ink' : 'sr-only')}
        >
          {legenda}
        </caption>
        <thead>
          <tr className="border-b border-border text-muted">
            {colunas.map((c) => (
              <th
                key={c.chave}
                scope="col"
                className={cx(
                  'px-3 py-2 font-semibold whitespace-nowrap',
                  c.alinhar === 'direita' ? 'text-right' : 'text-left',
                )}
              >
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.length === 0 ? (
            <tr>
              <td colSpan={colunas.length} className="px-3 py-6 text-center text-muted">
                {vazio}
              </td>
            </tr>
          ) : (
            linhas.map((linha) => (
              <tr key={chaveLinha(linha)} className="border-b border-border last:border-0">
                {colunas.map((c) => (
                  <td
                    key={c.chave}
                    className={cx(
                      'px-3 py-2.5 align-middle',
                      c.alinhar === 'direita' && 'text-right tabular-nums',
                      c.className,
                    )}
                  >
                    {c.render(linha)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
