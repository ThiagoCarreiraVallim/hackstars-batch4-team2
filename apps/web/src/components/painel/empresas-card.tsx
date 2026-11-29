import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@frota/ui';
import type { ResumoEmpresas } from '@/lib/indicadores/api';
import { formatarCompacto, formatarInteiro } from '@/lib/painel/formato';

const COLUNAS = [
  'Empresa',
  'Veículos',
  'Ativos',
  'Próprios',
  'Locados',
  'Condutores',
  'Abastecimentos',
  'Bloqueios',
  'Gasto 12 meses',
  'Média mensal',
];

/** "Por empresa · base completa do Prime" (só diretoria e gestão de frota). */
export function EmpresasCard({ resumo }: { resumo: ResumoEmpresas }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold text-ink">
          <h2>Por empresa · base completa do Prime</h2>
        </CardTitle>
        <CardDescription>
          Frota de hoje; abastecimentos, bloqueios e gasto de combustível nos últimos {resumo.meses}{' '}
          meses completos.
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {COLUNAS.map((c, i) => (
                <TableHead key={c} className={i > 0 ? 'text-right' : undefined}>
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {resumo.empresas.map((e) => {
              const tentativas = e.abastecimentos + e.bloqueios;
              const pct = tentativas ? Math.round((e.bloqueios / tentativas) * 1000) / 10 : 0;
              return (
                <TableRow key={e.empresaId}>
                  <TableCell className="font-medium">{e.empresa}</TableCell>
                  {[
                    e.veiculos,
                    e.ativos,
                    e.proprios,
                    e.locados,
                    e.condutores,
                    e.abastecimentos,
                  ].map((v, i) => (
                    <TableCell key={i} className="text-right tabular-nums">
                      {formatarInteiro(v)}
                    </TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">
                    {formatarInteiro(e.bloqueios)} ({String(pct).replace('.', ',')} %)
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatarCompacto(e.gasto)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatarCompacto(e.mediaMensal)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
