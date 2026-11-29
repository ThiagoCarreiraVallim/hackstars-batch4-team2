'use client';

// Mapa de unidades na tela: cidade e UF de cada filial (unidade do Prime), editável em linha
// por quem tem veiculos:editar. A Server Action confere a permissão de novo.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { salvarCidadeFilial } from '@/lib/acoes-importacao';
import type { Filial } from '@/lib/importacao-api/api';
import { UFS } from '@/lib/importacao-api/formulario';

function LinhaFilial({ filial, podeEditar }: { filial: Filial; podeEditar: boolean }) {
  const router = useRouter();
  const [cidade, setCidade] = useState(filial.cidade);
  const [uf, setUf] = useState(filial.uf);
  const [pendente, iniciar] = useTransition();
  const alterado = cidade.trim() !== filial.cidade || uf !== filial.uf;
  const unidade = filial.unidadePrime ?? filial.nome;

  function salvar() {
    const f = new FormData();
    f.set('id', filial.id);
    f.set('cidade', cidade);
    f.set('uf', uf);
    iniciar(async () => {
      const r = await salvarCidadeFilial(f);
      if (r.ok) {
        toast.success(`Cidade de ${unidade} salva.`);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <TableRow>
      <TableCell className="font-medium">{unidade}</TableCell>
      {podeEditar ? (
        <>
          <TableCell>
            <Input
              aria-label={`Cidade de ${unidade}`}
              value={cidade}
              maxLength={80}
              onChange={(e) => setCidade(e.target.value)}
              className="h-11 min-w-48"
            />
          </TableCell>
          <TableCell>
            <Select value={uf} onValueChange={setUf}>
              <SelectTrigger
                aria-label={`UF de ${unidade}`}
                className="h-11 w-24 data-[size=default]:h-11"
              >
                <SelectValue placeholder="UF">{uf || undefined}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {UFS.map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TableCell>
          <TableCell className="text-right">
            <Button
              variant="outline"
              onClick={salvar}
              disabled={!alterado || !cidade.trim() || pendente}
            >
              {pendente ? 'Salvando…' : 'Salvar'}
            </Button>
          </TableCell>
        </>
      ) : (
        <>
          <TableCell>{filial.cidade}</TableCell>
          <TableCell>{filial.uf}</TableCell>
        </>
      )}
    </TableRow>
  );
}

export function MapaUnidades({
  filiais,
  podeEditar,
  erro = null,
}: {
  filiais: Filial[];
  podeEditar: boolean;
  erro?: string | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mapa de unidades</CardTitle>
        <CardDescription>
          O Prime não informa a cidade da unidade. Importe o mapa ou corrija aqui, linha a linha.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {erro ? (
          <p
            role="alert"
            className="rounded-lg border border-critico/30 bg-critico-suave p-3 text-sm text-critico"
          >
            {erro}
          </p>
        ) : filiais.length === 0 ? (
          <EstadoVazio titulo="Nenhuma filial cadastrada." />
        ) : (
          <Table aria-label="Mapa de unidades">
            <TableHeader>
              <TableRow>
                <TableHead>Unidade do Prime</TableHead>
                <TableHead>Cidade</TableHead>
                <TableHead>UF</TableHead>
                {podeEditar && <TableHead className="text-right">Ação</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filiais.map((f) => (
                <LinhaFilial key={f.id} filial={f} podeEditar={podeEditar} />
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
