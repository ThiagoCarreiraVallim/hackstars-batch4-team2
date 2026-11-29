import './globals.css';
import { Toaster } from '@frota/ui';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

// Inter variável servida pelo próprio app (next/font/local): o build não depende de rede.
const inter = localFont({
  src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  variable: '--font-inter',
  weight: '100 900',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'FrotAI · Amazônia Máquinas', template: '%s · FrotAI' },
  description: 'FrotAI: uma frota, uma visão, decisões no tempo certo.',
  applicationName: 'FrotAI',
};

export const viewport: Viewport = { themeColor: '#0B1020' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
