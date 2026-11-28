import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: { default: 'Frota · Amazônia Máquinas', template: '%s · Frota' },
  description: 'Uma frota, uma visão, decisões no tempo certo.',
};

export const viewport: Viewport = { themeColor: '#2B2173' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
