'use client';

// /trocar-senha (protótipo viewTroca): troca obrigatória da senha temporária.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@frota/ui';
import { useActionState, useState } from 'react';
import { trocarSenha } from '@/lib/acesso/acoes';
import { ESTADO_INICIAL } from '@/lib/estado-form';

function CampoSenha({ id, rotulo, visivel }: { id: string; rotulo: string; visivel: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        id={id}
        name={id}
        type={visivel ? 'text' : 'password'}
        autoComplete="new-password"
        minLength={8}
        maxLength={64}
        className="h-11"
        required
      />
    </div>
  );
}

export function FormTrocaSenha({ primeiroNome }: { primeiroNome: string }) {
  const [estado, acao, enviando] = useActionState(trocarSenha, ESTADO_INICIAL);
  const [visivel, setVisivel] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Crie a sua senha.</CardTitle>
        <CardDescription>
          Você entrou com uma senha temporária gerada pelo seu gestor.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={acao} className="flex flex-col gap-4">
          <p className="text-sm">
            Olá, {primeiroNome}. Escolha uma senha com pelo menos 8 caracteres.
          </p>
          <CampoSenha id="nova_senha" rotulo="Nova senha" visivel={visivel} />
          <CampoSenha id="repetir_senha" rotulo="Repita a senha" visivel={visivel} />
          <Button
            type="button"
            variant="ghost"
            className="self-start"
            aria-pressed={visivel}
            onClick={() => setVisivel((v) => !v)}
          >
            {visivel ? 'Esconder' : 'Mostrar'}
          </Button>
          {estado.mensagem && (
            <p
              role="alert"
              className="rounded-lg border border-critico/30 bg-critico-suave p-3 text-sm text-critico"
            >
              {estado.mensagem}
            </p>
          )}
          <Button type="submit" disabled={enviando} className="w-full">
            {enviando ? 'Salvando…' : 'Salvar e entrar'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
