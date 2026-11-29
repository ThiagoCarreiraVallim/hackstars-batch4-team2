// "Colunas esperadas" de cada importador (issue #51 item 2) com o link "Baixar modelo".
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
  buttonVariants,
} from '@frota/ui';
import { COLUNAS_ESPERADAS, NOTA_COLUNAS, ROTULO_FONTE } from '@/lib/importacao-api/apresentacao';

export const hrefModelo = (fonte: string) => `/importacao/modelo/${fonte}`;

export function ColunasEsperadas() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Colunas esperadas</CardTitle>
        <CardDescription>{NOTA_COLUNAS}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fonte</TableHead>
              <TableHead>Arquivo</TableHead>
              <TableHead>Obrigatórias</TableHead>
              <TableHead>Opcionais</TableHead>
              <TableHead>Coluna desconhecida</TableHead>
              <TableHead className="text-right">Modelo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {COLUNAS_ESPERADAS.map((c) => (
              <TableRow key={c.fonte}>
                <TableCell className="font-medium">{ROTULO_FONTE[c.fonte]}</TableCell>
                <TableCell className="whitespace-normal">{c.arquivo}</TableCell>
                <TableCell className="whitespace-normal">{c.obrigatorias}</TableCell>
                <TableCell className="whitespace-normal">{c.opcionais}</TableCell>
                <TableCell className="whitespace-normal">{c.desconhecida}</TableCell>
                <TableCell className="text-right">
                  <a
                    href={hrefModelo(c.fonte)}
                    download
                    className={buttonVariants({ variant: 'outline' })}
                  >
                    Baixar modelo
                  </a>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
