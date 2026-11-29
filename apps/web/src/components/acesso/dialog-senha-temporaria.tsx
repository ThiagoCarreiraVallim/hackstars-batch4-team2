'use client';

// Resultado do reset (protótipo modalReset): a senha temporária aparece só aqui, uma vez.
// Vive no estado do componente que abriu o diálogo; fechar descarta.
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@frota/ui';
import type { ResultadoReset } from '@/lib/acesso/api';

export function ConteudoSenhaTemporaria({
  nome,
  resultado,
}: {
  nome: string;
  resultado: ResultadoReset;
}) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p>
        Passe esta senha para <strong>{nome}</strong> pessoalmente ou por um canal seguro. No
        primeiro acesso, o sistema pede uma senha nova.
      </p>
      <p
        aria-label="Senha temporária"
        className="rounded-lg bg-muted py-4 text-center font-mono text-[32px] font-bold tracking-[0.3em] tabular-nums"
      >
        {resultado.senhaTemporaria}
      </p>
      <p className="text-muted-foreground">
        Entra com qualquer celular cadastrado:{' '}
        {resultado.telefones.length ? resultado.telefones.join(', ') : 'nenhum celular cadastrado'}.
        Esta senha aparece só agora.
      </p>
      {resultado.foraDaFilial && (
        <p className="rounded-lg bg-atencao-suave p-3 text-atencao">
          O reset foi feito fora da filial. A ação ficou registrada em seu nome.
        </p>
      )}
      {!resultado.desbloqueioImediato && (
        <p className="rounded-lg bg-info-suave p-3 text-info">
          O bloqueio do Logto expira em até 1 hora.
        </p>
      )}
    </div>
  );
}

export function DialogSenhaTemporaria({
  nome,
  resultado,
  onFechar,
}: {
  nome: string;
  resultado: ResultadoReset | null;
  onFechar: () => void;
}) {
  return (
    <Dialog open={resultado !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Senha temporária gerada</DialogTitle>
          <DialogDescription className="sr-only">Senha temporária de {nome}</DialogDescription>
        </DialogHeader>
        {resultado && <ConteudoSenhaTemporaria nome={nome} resultado={resultado} />}
        <DialogFooter>
          <Button onClick={onFechar}>Entendi</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
