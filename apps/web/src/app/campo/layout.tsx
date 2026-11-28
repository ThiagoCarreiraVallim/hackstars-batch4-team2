import type { ReactNode } from 'react';

// Rotas do PWA de campo (condutores): mobile-first, alvos de toque ≥ 44 px (R9).
export default function CampoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white">
      <header className="flex min-h-14 items-center bg-primary px-4 font-semibold text-white">
        Frota · Campo
      </header>
      <main className="flex flex-1 flex-col gap-4 p-4">{children}</main>
    </div>
  );
}
