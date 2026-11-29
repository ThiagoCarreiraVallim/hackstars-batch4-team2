'use client';

// Cadastro › Filiais (#70): empresa, nome e cidade, com "a confirmar" quando a cidade veio do
// Prime como "Não informada". Corrigir abre um modal; a gravação é na Server Action.
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SelectField,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextField,
} from '@frota/ui';
import { useState } from 'react';
import { FormAcao } from '@/components/form-acao';
import { acaoCorrigirFilial } from '@/lib/cadastro/filiais-postos-acoes';
import type { EmpresaCadastro, FilialCadastro } from '@/lib/cadastro/filiais-postos-api';
import {
  NOTA_FILIAIS,
  ROTULOS_FILIAL,
  cidadeAConfirmar,
  nomeEmpresa,
} from '@/lib/cadastro/filiais-postos';

export function AbaFiliais({
  filiais,
  empresas,
}: {
  filiais: FilialCadastro[];
  empresas: EmpresaCadastro[];
}) {
  const [editando, setEditando] = useState<FilialCadastro | null>(null);

  return (
    <section aria-label="Filiais" className="flex flex-col gap-3">
      <p role="note" className="text-sm text-muted-foreground">
        {NOTA_FILIAIS}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Empresa</TableHead>
            <TableHead>Nome</TableHead>
            <TableHead>Cidade</TableHead>
            <TableHead className="text-right">Ação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filiais.map((f) => (
            <TableRow key={f.id}>
              <TableCell>{nomeEmpresa(f, empresas)}</TableCell>
              <TableCell className="font-medium">{f.nome}</TableCell>
              <TableCell>
                <span className="flex items-center gap-2">
                  {f.cidade || '—'}
                  {cidadeAConfirmar(f.cidade) && <Badge variant="atencao">a confirmar</Badge>}
                </span>
              </TableCell>
              <TableCell className="text-right">
                <Button variant="outline" onClick={() => setEditando(f)}>
                  Corrigir
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={editando !== null} onOpenChange={(aberto) => !aberto && setEditando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Corrigir filial</DialogTitle>
            <DialogDescription>{NOTA_FILIAIS} Todos os campos são obrigatórios.</DialogDescription>
          </DialogHeader>
          {editando && (
            <FormAcao
              key={editando.id}
              acao={acaoCorrigirFilial.bind(null, editando.id)}
              botao="Salvar"
              rotulos={ROTULOS_FILIAL}
            >
              <SelectField
                id="empresa_id"
                name="empresa_id"
                rotulo={ROTULOS_FILIAL.empresa_id}
                required
                defaultValue={editando.empresaId ?? ''}
                opcoes={[
                  { valor: '', rotulo: 'Escolha' },
                  ...empresas.map((e) => ({ valor: e.id, rotulo: e.nome })),
                ]}
              />
              <TextField
                id="nome"
                name="nome"
                rotulo={ROTULOS_FILIAL.nome}
                required
                maxLength={100}
                defaultValue={editando.nome}
              />
              <TextField
                id="cidade"
                name="cidade"
                rotulo={ROTULOS_FILIAL.cidade}
                required
                maxLength={100}
                defaultValue={cidadeAConfirmar(editando.cidade) ? '' : editando.cidade}
              />
            </FormAcao>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
