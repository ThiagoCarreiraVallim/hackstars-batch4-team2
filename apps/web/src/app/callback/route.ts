import { handleSignIn } from '@logto/next/server-actions';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { getLogtoConfig } from '@/lib/logto';

// Redirect URI cadastrado no Logto: {LOGTO_BASE_URL}/callback
export async function GET(request: NextRequest) {
  await handleSignIn(getLogtoConfig(), request.nextUrl.searchParams);
  redirect('/conta');
}
