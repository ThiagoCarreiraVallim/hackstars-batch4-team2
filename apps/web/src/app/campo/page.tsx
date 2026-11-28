import { Button } from '@frota/ui';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Campo' };

export default function CampoPage() {
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Olá, condutor</h1>
      <p className="text-muted">Esta área vira o PWA offline-first dos condutores.</p>
      <Button className="w-full" disabled>
        Fazer checklist semanal (F03)
      </Button>
      <Button variant="ghost" className="w-full" disabled>
        Abrir chamado (F08)
      </Button>
    </>
  );
}
