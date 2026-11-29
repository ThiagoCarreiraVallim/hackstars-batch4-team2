'use client';

// Card "Setores dos gestores de filial" (protótipo userDepts): marca os setores de cada
// gestor e salva por linha (PUT /usuarios/:id/departamentos).
import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@frota/ui';
import { useState, useTransition } from 'react';
import { definirSetoresAcao } from '@/lib/departamentos/acoes';
import type { GestorFilial } from '@/lib/departamentos/api';
import { HINT_SETORES, MSG_SEM_SETOR } from '@/lib/departamentos/formulario';
import { SetoresCheckbox, type OpcaoSetor } from './setores-checkbox';

function LinhaGestor({ gestor, opcoes }: { gestor: GestorFilial; opcoes: readonly OpcaoSetor[] }) {
  const [setores, setSetores] = useState(() => gestor.departamentos.map((d) => d.id));
  const [pendente, iniciar] = useTransition();
  function salvar() {
    if (setores.length === 0) {
      toast.error(MSG_SEM_SETOR);
      return;
    }
    iniciar(async () => {
      const r = await definirSetoresAcao(gestor.logtoId, setores);
      if (r.ok) toast.success('Setores salvos.');
      else toast.error(r.erro);
    });
  }
  // setor descontinuado já marcado continua aparecendo (fica no escopo até tirar)
  const extras = gestor.departamentos.filter((d) => !opcoes.some((o) => o.id === d.id));
  return (
    <TableRow>
      <TableCell className="align-top">
        <div className="flex flex-col gap-1 py-2">
          <span className="font-medium">{gestor.nome ?? gestor.logtoId}</span>
          {gestor.departamentos.length === 0 && (
            <Badge variant="atencao">Sem setores: vê a filial inteira</Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="align-top">
        <span className="inline-block py-2">{gestor.filial?.nome ?? 'Sem filial'}</span>
      </TableCell>
      <TableCell>
        <SetoresCheckbox
          compacto
          opcoes={[
            ...opcoes,
            ...extras.map((d) => ({ id: d.id, nome: `${d.nome} (descontinuado)` })),
          ]}
          selecionados={setores}
          onChange={setSetores}
        />
      </TableCell>
      <TableCell className="text-right align-top">
        <Button variant="outline" disabled={pendente} onClick={salvar}>
          Salvar
        </Button>
      </TableCell>
    </TableRow>
  );
}

export function SetoresGestores({
  gestores,
  departamentos,
}: {
  gestores: GestorFilial[];
  departamentos: readonly OpcaoSetor[];
}) {
  return (
    <div className="flex flex-col gap-3">
      {gestores.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum gestor de departamento ainda. Eles aparecem aqui depois do primeiro acesso ou do
          cadastro em Usuários.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Gestor</TableHead>
              <TableHead>Filial</TableHead>
              <TableHead>Setores</TableHead>
              <TableHead className="text-right">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gestores.map((g) => (
              <LinhaGestor key={g.usuarioId} gestor={g} opcoes={departamentos} />
            ))}
          </TableBody>
        </Table>
      )}
      <p className="text-sm text-muted-foreground">{HINT_SETORES}</p>
    </div>
  );
}
