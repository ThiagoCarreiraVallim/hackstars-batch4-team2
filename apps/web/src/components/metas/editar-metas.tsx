'use client';
// "Editar metas" (só veiculos:editar): Sheet com a filial (ou todas, o padrão), a tabela
// departamento × metas, a linha "Padrão para departamento novo" e o mês a partir do qual vale.
// Salva pela Server Action (PUT /metas na API, com auditoria).
import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@frota/ui';
import { useActionState, useState } from 'react';
import type { EstadoMetas } from '@/lib/metas/acoes';
import type { Meta } from '@/lib/metas/api';
import { CAMPOS_META, PADRAO } from '@/lib/metas/formulario';

export interface EditarMetasProps {
  filiais: { id: string; cidade: string }[];
  departamentos: { id: string; nome: string }[];
  metas: Meta[];
  /** AAAA-MM sugerido para "Vale a partir de". */
  mes: string;
  acao: (anterior: EstadoMetas, form: FormData) => Promise<EstadoMetas>;
}

type Campo = (typeof CAMPOS_META)[number]['campo'];

/** Valor atual (a meta mais recente da filial × departamento) para preencher o campo. */
export function valorAtual(
  metas: Meta[],
  filialId: string | null,
  departamentoId: string | null,
  campo: Campo,
): string {
  const m = metas
    .filter((x) => x.filialId === filialId && x.departamentoId === departamentoId)
    .sort((a, b) => b.competenciaInicio.localeCompare(a.competenciaInicio))[0];
  if (!m) return '';
  const v = {
    combustivel: m.combustivelLitrosMes,
    manutencao: m.manutencaoReaisMes,
    custo_km: m.custoKmReais,
    checklist: m.checklistEmDiaPct,
  }[campo];
  return String(v).replace('.', ',');
}

export function EditarMetas({ filiais, departamentos, metas, mes, acao }: EditarMetasProps) {
  const [aberto, setAberto] = useState(false);
  const [filial, setFilial] = useState('todas');
  const [estado, enviar, pendente] = useActionState(
    async (anterior: EstadoMetas, form: FormData) => {
      const r = await acao(anterior, form);
      if (r.ok) {
        toast.success(r.mensagem ?? 'Metas salvas.');
        setAberto(false);
      }
      return r;
    },
    { ok: null },
  );
  const filialId = filial === 'todas' ? null : filial;
  const linhas = [
    ...departamentos.map((d) => ({ id: d.id, nome: d.nome, dep: d.id as string | null })),
    { id: PADRAO, nome: 'Padrão para departamento novo', dep: null },
  ];
  const erros = estado.erros ?? {};
  return (
    <Sheet open={aberto} onOpenChange={setAberto}>
      <SheetTrigger asChild>
        <Button variant="outline">Editar metas</Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>Editar metas</SheetTitle>
          <SheetDescription>
            Metas mensais por departamento. Departamento sem meta própria usa o padrão.
          </SheetDescription>
        </SheetHeader>
        <form action={enviar} className="flex flex-col gap-4 px-4" noValidate>
          {estado.ok === false && estado.mensagem && (
            <p
              role="alert"
              className="rounded-lg bg-critico-suave px-4 py-3 text-sm font-semibold text-critico"
            >
              {estado.mensagem}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="metas-filial">Filial</Label>
              <Select name="filial" value={filial} onValueChange={setFilial}>
                <SelectTrigger id="metas-filial" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="todas">Todas as filiais (padrão)</SelectItem>
                  {filiais.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.cidade}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="metas-mes">Vale a partir de</Label>
              <Input
                id="metas-mes"
                name="vale_a_partir"
                type="month"
                defaultValue={mes}
                className="h-11"
                aria-invalid={!!erros.vale_a_partir}
              />
              {erros.vale_a_partir && (
                <span className="text-xs text-critico">{erros.vale_a_partir}</span>
              )}
            </div>
          </div>
          <input type="hidden" name="linhas" value={linhas.map((l) => l.id).join(',')} />
          <Table key={filial}>
            <TableHeader>
              <TableRow>
                <TableHead>Departamento</TableHead>
                {CAMPOS_META.map((c) => (
                  <TableHead key={c.campo}>{c.rotulo}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium whitespace-normal">{l.nome}</TableCell>
                  {CAMPOS_META.map((c) => {
                    const nome = `${l.id}.${c.campo}`;
                    return (
                      <TableCell key={c.campo} className="align-top">
                        <Input
                          name={nome}
                          inputMode="decimal"
                          aria-label={`${l.nome}: ${c.rotulo}`}
                          defaultValue={valorAtual(metas, filialId, l.dep, c.campo)}
                          aria-invalid={!!erros[nome]}
                          className="h-11 w-28 tabular-nums"
                        />
                        {erros[nome] && (
                          <span className="block text-xs text-critico">{erros[nome]}</span>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <SheetFooter className="px-0">
            <Button type="submit" disabled={pendente}>
              {pendente ? 'Salvando…' : 'Salvar metas'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
