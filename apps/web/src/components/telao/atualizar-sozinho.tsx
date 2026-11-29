'use client';

// Refaz a página no servidor a cada `segundos` (router.refresh mantém a tela e troca só os
// dados). O telão fica aberto o dia todo sem ninguém clicar.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function AtualizarSozinho({ segundos }: { segundos: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), segundos * 1000);
    return () => clearInterval(id);
  }, [router, segundos]);
  return null;
}
