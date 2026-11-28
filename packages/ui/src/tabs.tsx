import { cx } from './cx';
import { LinkPadrao, type LinkComponent } from './link';

export interface TabItem {
  id: string;
  rotulo: string;
  href: string;
}

export interface TabsProps {
  itens: TabItem[];
  ativo: string;
  /** Nome acessível da navegação, ex.: "Seções da ficha". */
  rotulo: string;
  Link?: LinkComponent;
}

/**
 * Abas por URL (funcionam em Server Component, sem JS): cada aba é um link e a ativa
 * leva `aria-current="page"`.
 */
export function Tabs({ itens, ativo, rotulo, Link = LinkPadrao }: TabsProps) {
  return (
    <nav aria-label={rotulo} className="flex gap-1 overflow-x-auto border-b border-border">
      {itens.map((item) => {
        const on = item.id === ativo;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={cx(
              'inline-flex min-h-11 items-center border-b-[3px] px-4 text-[15px] whitespace-nowrap',
              on
                ? 'border-primary font-bold text-ink'
                : 'border-transparent font-semibold text-muted hover:text-ink',
            )}
          >
            {item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
