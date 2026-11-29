'use client';

// Confirmação para descontinuar departamento em uso (protótipo deptUso).
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@frota/ui';
import { mensagemDescontinuar } from '@/lib/departamentos/formulario';

export interface AlvoDescontinuar {
  id: string;
  nome: string;
  pessoas: number;
  veiculos: number;
}

export function DialogDescontinuar({
  alvo,
  pendente,
  onConfirmar,
  onFechar,
}: {
  alvo: AlvoDescontinuar | null;
  pendente?: boolean;
  onConfirmar: () => void;
  onFechar: () => void;
}) {
  return (
    <Dialog open={alvo !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Descontinuar departamento</DialogTitle>
          <DialogDescription>
            {alvo ? mensagemDescontinuar(alvo.nome, alvo.pessoas, alvo.veiculos) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={pendente}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={onConfirmar} disabled={pendente}>
            Descontinuar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
