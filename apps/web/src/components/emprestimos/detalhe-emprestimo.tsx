// Detalhe do empréstimo (o modalEmp do protótipo): checklists de saída e devolução lado a
// lado, a diferença entre eles e o histórico.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, cn } from '@frota/ui';
import type { Detalhe, LadoChecklist } from '@/lib/emprestimos/api';
import { dataHora, resumoPedido, rotuloNivel, textoDiferenca } from '@/lib/emprestimos/tela';

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="text-right text-ink">{valor}</dd>
    </div>
  );
}

function CartaoLado({ titulo, lado }: { titulo: string; lado: LadoChecklist }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <h3 className="font-semibold text-ink">{titulo}</h3>
      {lado.feitoEm ? (
        <dl className="flex flex-col gap-1">
          <Linha rotulo="Data" valor={dataHora(lado.feitoEm)} />
          <Linha rotulo="Por" valor={lado.por ?? '—'} />
          <Linha rotulo="Responsável" valor={lado.responsavel} />
          <Linha
            rotulo="Hodômetro"
            valor={
              <span className="tabular-nums">{lado.km?.toLocaleString('pt-BR') ?? '—'} km</span>
            }
          />
          <Linha rotulo="Combustível" valor={rotuloNivel(lado.nivelCombustivel)} />
          <Linha rotulo="Fotos" valor={<span className="tabular-nums">{lado.fotos}</span>} />
          <Linha
            rotulo="Problemas"
            valor={lado.problemas.length ? lado.problemas.join('; ') : 'Nenhum'}
          />
          {lado.observacoes && <Linha rotulo="Observações" valor={lado.observacoes} />}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">
          pendente{lado.por ? ` · com ${lado.por}` : ''} · responsável: {lado.responsavel}
        </p>
      )}
    </section>
  );
}

export function DetalheEmprestimo({ detalhe }: { detalhe: Detalhe }) {
  const diferenca = textoDiferenca(detalhe);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {detalhe.departamentoOrigem.nome} → {detalhe.departamentoDestino.nome} ·{' '}
        {detalhe.condutor.nome} · {resumoPedido(detalhe)}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <CartaoLado
          titulo={`Checklist de saída (${detalhe.departamentoOrigem.nome})`}
          lado={detalhe.saida}
        />
        <CartaoLado
          titulo={`Checklist de devolução (${detalhe.departamentoDestino.nome})`}
          lado={detalhe.devolucao}
        />
      </div>
      {diferenca && (
        <p
          role="status"
          className={cn(
            'rounded-lg p-3 text-sm font-medium',
            diferenca.variante === 'critico'
              ? 'bg-critico-suave text-critico'
              : 'bg-ok-suave text-ok',
          )}
        >
          {diferenca.texto}
        </p>
      )}
      {detalhe.motivoRecusa && (
        <p className="rounded-lg bg-critico-suave p-3 text-sm text-critico">
          Recusado: {detalhe.motivoRecusa}
        </p>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="font-semibold text-ink">Histórico</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-32">Data</TableHead>
              <TableHead>O que aconteceu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {detalhe.historico.map((h, i) => (
              <TableRow key={i}>
                <TableCell className="tabular-nums">{dataHora(h.ocorridoEm)}</TableCell>
                <TableCell className="whitespace-normal">{h.texto}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
