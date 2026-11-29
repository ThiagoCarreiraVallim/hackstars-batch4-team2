'use client';

// Tabela de empréstimos: pedido, veículo, de → para, quem usa, situação e as ações que a API
// permite para a sessão (acoes_permitidas). "Detalhes" abre o modal com os dois checklists.
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@frota/ui';
import { useState, useTransition } from 'react';
import { ListaErros } from '@/components/cadastro/lista-erros';
import {
  cancelarEmprestimoAcao,
  designarEmprestimoAcao,
  detalheEmprestimoAcao,
} from '@/lib/emprestimos/acoes';
import type { Detalhe, Emprestimo, PessoaEquipe } from '@/lib/emprestimos/api';
import { acaoDaLinha, badgeDaSituacao, dataCurta, resumoPedido } from '@/lib/emprestimos/tela';
import { DetalheEmprestimo } from './detalhe-emprestimo';

function Designar({
  e,
  etapa,
  equipe,
  atual,
}: {
  e: Emprestimo;
  etapa: 'saida' | 'devolucao';
  equipe: PessoaEquipe[];
  atual?: PessoaEquipe | null;
}) {
  const [executor, setExecutor] = useState(atual?.id ?? '');
  const [pendente, iniciar] = useTransition();
  const rotulo = etapa === 'saida' ? 'Indicar para o checklist de saída' : 'Devolver veículo';
  function enviar() {
    iniciar(async () => {
      const r = await designarEmprestimoAcao(e.id, etapa, executor);
      if (r.ok)
        toast.success(
          etapa === 'saida'
            ? 'Checklist de saída indicado.'
            : 'Devolução pedida: checklist indicado.',
        );
      else toast.error(r.erros.join(' '));
    });
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {atual && etapa === 'saida' && (
        <span className="text-sm text-muted-foreground">Checklist de saída com {atual.nome}</span>
      )}
      <Select value={executor} onValueChange={setExecutor}>
        <SelectTrigger
          aria-label={`Quem faz o checklist de ${etapa === 'saida' ? 'saída' : 'devolução'} de ${e.codigo}`}
          className="h-11 w-48"
        >
          <SelectValue placeholder="Escolha da equipe" />
        </SelectTrigger>
        <SelectContent>
          {equipe.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="outline" disabled={pendente || !executor} onClick={enviar}>
        {rotulo}
      </Button>
    </div>
  );
}

export interface TabelaEmprestimosProps {
  emprestimos: Emprestimo[];
  /** Equipes por setor (chaveEquipe), para os selects de designação. */
  equipes: Record<string, PessoaEquipe[]>;
}

export function TabelaEmprestimos({ emprestimos, equipes }: TabelaEmprestimosProps) {
  const [aberto, setAberto] = useState<Emprestimo | null>(null);
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null);
  const [erros, setErros] = useState<string[]>([]);
  const [carregando, iniciar] = useTransition();

  function abrir(e: Emprestimo) {
    setAberto(e);
    setDetalhe(null);
    setErros([]);
    iniciar(async () => {
      const r = await detalheEmprestimoAcao(e.id);
      if (r.ok) setDetalhe(r.dado);
      else setErros(r.erros);
    });
  }

  function cancelar(e: Emprestimo) {
    iniciar(async () => {
      const r = await cancelarEmprestimoAcao(e.id);
      if (r.ok) toast.success(`${e.codigo} cancelado.`);
      else toast.error(r.erros.join(' '));
    });
  }

  if (!emprestimos.length)
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">Nenhum empréstimo ainda.</p>
    );

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Pedido</TableHead>
            <TableHead>Veículo</TableHead>
            <TableHead>De → para</TableHead>
            <TableHead>Quem usa</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {emprestimos.map((e) => {
            const badge = badgeDaSituacao(e.situacao);
            const acao = acaoDaLinha(e);
            return (
              <TableRow key={e.id}>
                <TableCell>
                  <p className="font-medium text-ink">{e.codigo}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {dataCurta(e.criadoEm)}
                  </p>
                </TableCell>
                <TableCell>
                  <p className="font-medium text-ink">{e.veiculo.placa}</p>
                  <p className="text-xs text-muted-foreground">{e.veiculo.modelo}</p>
                </TableCell>
                <TableCell>
                  {e.departamentoOrigem.nome} → {e.departamentoDestino.nome}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <p className="text-ink">{e.condutor.nome}</p>
                  <p className="text-xs text-muted-foreground">{resumoPedido(e)}</p>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={badge.variante}>{badge.rotulo}</Badge>
                    {e.problemaNovo && <Badge variant="critico">Problema novo</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {acao?.tipo === 'designar_saida' && (
                      <Designar
                        e={e}
                        etapa="saida"
                        equipe={equipes[acao.chave] ?? []}
                        atual={acao.atual}
                      />
                    )}
                    {acao?.tipo === 'devolver' && (
                      <Designar e={e} etapa="devolucao" equipe={equipes[acao.chave] ?? []} />
                    )}
                    {acao?.tipo === 'texto' && (
                      <span className="text-sm text-muted-foreground">{acao.texto}</span>
                    )}
                    {e.acoesPermitidas.includes('cancelar') &&
                      !e.acoesPermitidas.includes('autorizar') && (
                        <Button variant="ghost" disabled={carregando} onClick={() => cancelar(e)}>
                          Cancelar
                        </Button>
                      )}
                    <Button variant="ghost" onClick={() => abrir(e)}>
                      Detalhes
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Dialog open={aberto !== null} onOpenChange={(a) => !a && setAberto(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {aberto?.codigo} · {aberto?.veiculo.placa}
            </DialogTitle>
            <DialogDescription className="sr-only">Detalhes do empréstimo</DialogDescription>
          </DialogHeader>
          <ListaErros erros={erros} />
          {detalhe ? (
            <DetalheEmprestimo detalhe={detalhe} />
          ) : (
            !erros.length && (
              <div
                className="flex flex-col gap-3"
                aria-busy="true"
                aria-label="Carregando detalhes"
              >
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-40 w-full" />
              </div>
            )
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
