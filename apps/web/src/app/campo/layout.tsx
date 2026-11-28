import { AvisoSimulado } from '@frota/ui';
import type { ReactNode } from 'react';
import { ShellCampo } from '@/components/shells';
import { MENU_CAMPO } from '@/lib/navegacao';

// Rotas do PWA de campo (condutores): mobile-first, alvos de toque >= 44 px (R9).
export default function CampoLayout({ children }: { children: ReactNode }) {
  return (
    <ShellCampo nav={MENU_CAMPO} extra={<AvisoSimulado texto="demo · simulado" />}>
      {children}
    </ShellCampo>
  );
}
