'use client';

// Cadastro › Postos e preços (#70): cadastro do posto e preço do litro por combustível, com
// "provisório" quando o preço é só do RPA ou do seed. O preço corrigido vira o vigente.
import { PRODUTOS_POSTO } from '@frota/domain';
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
import { acaoCorrigirPosto } from '@/lib/cadastro/filiais-postos-acoes';
import type { PostoCadastro } from '@/lib/cadastro/filiais-postos-api';
import {
  NOTA_POSTOS,
  PRODUTO_COLUNAS,
  ROTULOS_POSTO,
  SELO_ROTULOS,
  formatarDistancia,
  formatarPrecoLitro,
  precoParaCampo,
  precoProvisorio,
  precosAtuais,
} from '@/lib/cadastro/filiais-postos';

function CelulaPreco({ posto, produto }: { posto: PostoCadastro; produto: string }) {
  const p = posto.precos.find((x) => x.produto === produto);
  if (!p) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="tabular-nums">{formatarPrecoLitro(p.preco)}</span>
      {precoProvisorio(p) && <Badge variant="atencao">provisório</Badge>}
    </span>
  );
}

export function AbaPostos({ postos }: { postos: PostoCadastro[] }) {
  const [editando, setEditando] = useState<PostoCadastro | null>(null);
  const atuais = editando ? precosAtuais(editando.precos) : {};

  return (
    <section aria-label="Postos e preços" className="flex flex-col gap-3">
      <p role="note" className="text-sm text-muted-foreground">
        {NOTA_POSTOS}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Posto</TableHead>
            <TableHead>Endereço</TableHead>
            <TableHead className="text-right">Distância</TableHead>
            <TableHead>Selo</TableHead>
            {PRODUTOS_POSTO.map((p) => (
              <TableHead key={p} className="text-right">
                {PRODUTO_COLUNAS[p]}
              </TableHead>
            ))}
            <TableHead className="text-right">Ação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {postos.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <div className="font-medium">{p.nome}</div>
                {p.cidade && <div className="text-xs text-muted-foreground">{p.cidade}</div>}
              </TableCell>
              <TableCell>{p.endereco ?? '—'}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatarDistancia(p.distanciaKm)}
              </TableCell>
              <TableCell>
                {p.selo ? <Badge variant="ok">{SELO_ROTULOS[p.selo]}</Badge> : '—'}
              </TableCell>
              {PRODUTOS_POSTO.map((produto) => (
                <TableCell key={produto} className="text-right">
                  <CelulaPreco posto={p} produto={produto} />
                </TableCell>
              ))}
              <TableCell className="text-right">
                <Button variant="outline" onClick={() => setEditando(p)}>
                  Corrigir
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={editando !== null} onOpenChange={(aberto) => !aberto && setEditando(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Corrigir posto</DialogTitle>
            <DialogDescription>{NOTA_POSTOS}</DialogDescription>
          </DialogHeader>
          {editando && (
            <FormAcao
              key={editando.id}
              acao={acaoCorrigirPosto.bind(null, editando.id, atuais)}
              botao="Salvar"
              rotulos={ROTULOS_POSTO}
            >
              <TextField
                id="nome"
                name="nome"
                rotulo="Nome"
                required
                maxLength={120}
                defaultValue={editando.nome}
              />
              <TextField
                id="endereco"
                name="endereco"
                rotulo="Endereço"
                maxLength={200}
                defaultValue={editando.endereco ?? ''}
              />
              <TextField
                id="distancia_km"
                name="distancia_km"
                rotulo="Distância da rota (km)"
                inputMode="decimal"
                defaultValue={
                  editando.distanciaKm === null ? '' : precoParaCampo(editando.distanciaKm)
                }
              />
              <SelectField
                id="selo"
                name="selo"
                rotulo="Selo"
                defaultValue={editando.selo ?? ''}
                opcoes={[
                  { valor: '', rotulo: 'Nenhum' },
                  { valor: 'melhor_escolha', rotulo: SELO_ROTULOS.melhor_escolha },
                  { valor: 'boa', rotulo: SELO_ROTULOS.boa },
                ]}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                {PRODUTOS_POSTO.map((produto) => (
                  <TextField
                    key={produto}
                    id={`preco_${produto}`}
                    name={`preco_${produto}`}
                    rotulo={`${PRODUTO_COLUNAS[produto]} (R$/L)`}
                    inputMode="decimal"
                    placeholder="0,000"
                    defaultValue={precoParaCampo(atuais[produto])}
                  />
                ))}
              </div>
            </FormAcao>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
