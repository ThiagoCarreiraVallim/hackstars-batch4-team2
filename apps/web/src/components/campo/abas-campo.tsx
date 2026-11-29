'use client';

// Abas fixas no rodapé do /campo. Com o veículo bloqueado ou em aprovação (C2), Postos,
// Chamados e Cadastro ficam travadas (as rotas também redirecionam no servidor).
import { cn } from '@frota/ui';
import {
  ClipboardCheck,
  Fuel,
  Home,
  Lock,
  MessageSquareWarning,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { itemAtivo, type IconeCampo, type ItemMenuCampo } from '@/lib/navegacao';

const ICONES: Record<IconeCampo, LucideIcon> = {
  inicio: Home,
  checklist: ClipboardCheck,
  postos: Fuel,
  chamados: MessageSquareWarning,
  cadastro: UserRound,
};

export const TITULO_TRAVADA = 'Bloqueado até o checklist ser aprovado';

export function AbasCampo({ itens, travado }: { itens: ItemMenuCampo[]; travado: boolean }) {
  const ativo = itemAtivo(usePathname() ?? '/campo', itens);
  return (
    <nav
      aria-label="Navegação do campo"
      className="fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-md border-t bg-card pb-[env(safe-area-inset-bottom)]"
      style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}
    >
      {itens.map((item) => {
        const classe =
          'flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-semibold';
        if (travado && item.travavel) {
          return (
            <span
              key={item.href}
              role="link"
              aria-disabled="true"
              title={TITULO_TRAVADA}
              className={cn(classe, 'cursor-not-allowed text-muted-foreground/60')}
            >
              <Lock aria-hidden="true" className="size-5" />
              <span className="truncate">{item.rotulo}</span>
              <span className="sr-only">: {TITULO_TRAVADA}</span>
            </span>
          );
        }
        const Icone = ICONES[item.icone];
        const on = item.href === ativo;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={cn(classe, on ? 'text-primary' : 'text-muted-foreground')}
          >
            <Icone aria-hidden="true" className="size-5" />
            <span className="truncate">{item.rotulo}</span>
          </Link>
        );
      })}
    </nav>
  );
}
