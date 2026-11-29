'use client';

// "CRLV digital" (modalCrlv): dados do documento e, se a API expuser, o link do arquivo.
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  buttonVariants,
  cn,
} from '@frota/ui';
import type { CrlvDados } from '@/lib/campo/crlv';
import { formatarPlaca } from '@/lib/formatar';

export function linhasCrlv(d: CrlvDados): [string, string][] {
  return [
    ['Placa', formatarPlaca(d.placa)],
    ['Modelo', d.modelo],
    ['Combustível', d.combustivel],
    ['Propriedade', d.propriedade],
    ['Exercício', d.exercicio],
    ['Válido até', d.validade],
  ];
}

export function DialogCrlv({
  dados,
  rotulo = 'Ver CRLV digital',
}: {
  dados: CrlvDados;
  rotulo?: string;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full">
          {rotulo}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>CRLV digital</DialogTitle>
          <DialogDescription>
            Documento do veículo cadastrado pela gestão de frota.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {linhasCrlv(dados).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-semibold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {dados.url && (
          <a
            href={dados.url}
            target="_blank"
            rel="noopener"
            className={cn(buttonVariants(), 'w-full')}
          >
            Baixar CRLV
          </a>
        )}
      </DialogContent>
    </Dialog>
  );
}
