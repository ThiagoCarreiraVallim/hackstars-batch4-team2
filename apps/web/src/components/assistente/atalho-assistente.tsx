'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ROTA_ASSISTENTE, ehAtalhoAssistente } from '@/lib/assistente/atalho';

/**
 * ⌘K / Ctrl+K abre o assistente de qualquer tela da gestão. Só entra na casca de quem usa o
 * assistente (a rota confere de novo no servidor).
 */
export function AtalhoAssistente() {
  const router = useRouter();
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (!ehAtalhoAssistente(e)) return;
      e.preventDefault();
      if (window.location.pathname === ROTA_ASSISTENTE) {
        document.getElementById('pergunta-assistente')?.focus();
        return;
      }
      router.push(ROTA_ASSISTENTE);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [router]);
  return null;
}
