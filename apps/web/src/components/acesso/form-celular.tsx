'use client';

// /entrar: a pessoa digita qualquer celular cadastrado; a Server Action resolve o código de
// acesso e abre o Logto, onde ela digita a senha. Sem contas de demonstração nem senha padrão.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@frota/ui';
import { useActionState, useState } from 'react';
import { entrarComCelular } from '@/lib/acesso/acoes';
import { mascararDigitacao } from '@/lib/acesso/entrar';
import { ESTADO_INICIAL } from '@/lib/estado-form';

export function FormCelular() {
  const [estado, acao, enviando] = useActionState(entrarComCelular, ESTADO_INICIAL);
  const [celular, setCelular] = useState('');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Entrar</CardTitle>
        <CardDescription>Use qualquer um dos seus celulares cadastrados.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={acao} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="celular">Celular</Label>
            <Input
              id="celular"
              name="celular"
              type="tel"
              inputMode="tel"
              autoComplete="username"
              placeholder="(65) 99999-9999"
              className="h-11 tabular-nums"
              value={celular}
              onChange={(e) => setCelular(mascararDigitacao(e.target.value))}
              aria-invalid={estado.ok === false || undefined}
              aria-describedby={estado.mensagem ? 'celular-erro' : undefined}
              required
            />
          </div>
          {estado.mensagem && (
            <p
              id="celular-erro"
              role="alert"
              className="rounded-lg border border-critico/30 bg-critico-suave p-3 text-sm text-critico"
            >
              {estado.mensagem}
            </p>
          )}
          <Button type="submit" disabled={enviando} className="w-full">
            {enviando ? 'Conferindo…' : 'Continuar'}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Na próxima tela, digite a sua senha.
          </p>
        </form>
      </CardContent>
      <CardFooter className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
        <p>
          <strong className="text-ink">Ainda não tem acesso?</strong> Procure o gestor de frota. O
          cadastro é feito só por ele. <strong className="text-ink">Esqueceu a senha?</strong> Peça
          ao gestor da sua filial uma senha nova.
        </p>
        <a href="/login" className="text-xs underline-offset-4 hover:underline">
          Equipe administrativa: entrar com usuário
        </a>
      </CardFooter>
    </Card>
  );
}
