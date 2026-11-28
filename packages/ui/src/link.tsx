import type { ComponentType, ReactNode } from 'react';

/**
 * Componente de link injetável. O pacote não depende do Next: o app passa `next/link`
 * (navegação no cliente); sem ele, vira `<a>` comum.
 */
export type LinkComponent = ComponentType<{
  href: string;
  className?: string;
  children?: ReactNode;
  'aria-current'?: 'page' | 'step' | undefined;
  'aria-label'?: string;
}>;

export const LinkPadrao: LinkComponent = ({ children, ...props }) => <a {...props}>{children}</a>;
