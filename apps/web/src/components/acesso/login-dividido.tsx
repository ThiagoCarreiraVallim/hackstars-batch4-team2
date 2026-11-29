// Tela dividida do login (#56, protótipo viewLogin): escura à esquerda com a marca, clara à
// direita com o formulário. No celular vira uma coluna.
import type { ReactNode } from 'react';

export function LoginDividido({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-2">
      <section className="relative flex flex-col justify-between gap-8 overflow-hidden bg-ink px-6 py-8 text-white lg:px-14 lg:py-12">
        {/* grade decorativa (lgrid do protótipo) */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-15 [background-image:linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] [background-size:48px_48px]"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/frotai-logo.png" alt="FrotAI" className="relative h-9 w-auto self-start" />
        <div className="relative flex max-w-lg flex-col gap-4">
          <h1 className="text-3xl font-bold leading-tight lg:text-4xl">
            Gestão de frota com inteligência artificial.
          </h1>
          <p className="text-white/75">
            Um sistema só, em quatro níveis: operação, gestor de filial, gestor de frota e
            diretoria.
          </p>
        </div>
        <span className="relative hidden text-sm text-white/50 lg:block">FrotAI</span>
      </section>
      <section className="flex items-start justify-center px-4 py-8 lg:items-center lg:px-10">
        <div className="w-full max-w-md">{children}</div>
      </section>
    </main>
  );
}
