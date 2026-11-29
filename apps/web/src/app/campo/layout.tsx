import { buttonVariants, cn } from '@frota/ui';
import { MessageCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { AbasCampo } from '@/components/campo/abas-campo';
import { CabecalhoCampo } from '@/components/campo/cabecalho-campo';
import {
  horaCuiaba,
  linkWhatsappAgente,
  obterContextoCampo,
  opcoesVeiculos,
} from '@/lib/campo/contexto';
import { travaApp } from '@/lib/campo/situacao';
import { MENU_CAMPO } from '@/lib/navegacao';

export const dynamic = 'force-dynamic';

// App do condutor (viewOp): mobile-first, alvos de toque >= 44 px (R9).
export default async function CampoLayout({ children }: { children: ReactNode }) {
  const ctx = await obterContextoCampo();
  const ok = ctx.tipo === 'ok' ? ctx : null;
  const status = ok?.situacaoChecklist?.status;
  const whatsapp = linkWhatsappAgente();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-x-hidden bg-background">
      <CabecalhoCampo
        primeiroNome={ok?.primeiroNome}
        filial={ok?.filial}
        departamento={ok?.departamento}
        hora={horaCuiaba(new Date())}
        bloqueado={status === 'bloqueado'}
        veiculos={ok ? opcoesVeiculos(ok.veiculos) : []}
        veiculoAtual={ok?.veiculoAtual?.id}
      />
      <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 pb-24">
        {children}
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener"
            className={cn(buttonVariants({ variant: 'ghost' }), 'w-full')}
          >
            <MessageCircle aria-hidden="true" />
            Abrir atendimento no WhatsApp
          </a>
        )}
      </main>
      <AbasCampo itens={MENU_CAMPO} travado={travaApp(status)} />
    </div>
  );
}
