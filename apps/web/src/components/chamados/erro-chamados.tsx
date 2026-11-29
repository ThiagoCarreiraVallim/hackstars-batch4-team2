'use client';

// Cartão de erro quando a API de chamados falha: mostra o motivo e recarrega a página.
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export function ErroChamados({
  mensagem,
  titulo = 'Não foi possível carregar os chamados.',
}: {
  mensagem: string;
  titulo?: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <Card role="alert" className="border-critico/40">
      <CardHeader>
        <CardTitle className="text-ink">{titulo}</CardTitle>
        <CardDescription>{mensagem}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button type="button" disabled={pendente} onClick={() => iniciar(() => router.refresh())}>
          Tentar de novo
        </Button>
      </CardContent>
    </Card>
  );
}
