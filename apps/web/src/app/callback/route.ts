import { handleSignIn } from '@logto/next/server-actions';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { concluirLogin, getLogtoConfig } from '@/lib/logto';

// Redirect URI cadastrado no Logto: {LOGTO_BASE_URL}/callback
export async function GET(request: NextRequest) {
  // redirect() fora do try: ele lança NEXT_REDIRECT, que não pode ser capturado
  const destino = await concluirLogin(() =>
    handleSignIn(getLogtoConfig(), request.nextUrl.searchParams),
  );
  redirect(destino);
}
