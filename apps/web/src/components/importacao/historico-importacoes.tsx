// Últimas importações recebidas (GET /importacoes), com o estado vazio da tela.
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EstadoVazio,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@frota/ui';
import type { Importacao } from '@/lib/importacao-api/api';
import { NENHUMA_IMPORTACAO, SITUACAO_BADGE, rotuloFonte } from '@/lib/importacao-api/apresentacao';
import { formatarDataHora, formatarNumero } from '@/lib/formatar';

export function HistoricoImportacoes({ itens }: { itens: Importacao[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Últimas importações</CardTitle>
      </CardHeader>
      <CardContent>
        {itens.length === 0 ? (
          <EstadoVazio
            titulo={NENHUMA_IMPORTACAO}
            descricao="Escolha um arquivo acima e valide para ver a prévia."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quando</TableHead>
                <TableHead>Fonte</TableHead>
                <TableHead>Arquivo</TableHead>
                <TableHead>Enviado por</TableHead>
                <TableHead className="text-right">Válidas</TableHead>
                <TableHead className="text-right">Com erro</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map((i) => {
                const badge = SITUACAO_BADGE[i.situacao];
                return (
                  <TableRow key={i.id}>
                    <TableCell className="tabular-nums">
                      {formatarDataHora(new Date(i.criadoEm))}
                    </TableCell>
                    <TableCell>{rotuloFonte(i.fonte)}</TableCell>
                    <TableCell className="max-w-56 truncate">{i.arquivoNome}</TableCell>
                    <TableCell>{i.enviadoPor}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarNumero(i.linhasValidas)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarNumero(i.linhasErro)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>{badge.rotulo}</Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
