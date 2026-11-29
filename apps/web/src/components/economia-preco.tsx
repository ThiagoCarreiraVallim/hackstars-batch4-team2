// Aba "Economia de preço" do painel (F11): KPIs, gráfico mês a mês e tabela por cidade.
// Server Component; recebe a resposta já validada de GET /indicadores/economia.
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartCard,
  EstadoVazio,
  GraficoBarras,
  KpiCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@frota/ui';
import { TriangleAlertIcon } from 'lucide-react';
import type { Economia } from '@/lib/economia/api';
import {
  AVISO_COBERTURA,
  CONFIG_ECONOMIA,
  coberturaBaixa,
  formatarLitros,
  formatarPorcento,
  formatarPrecoLitro,
  fracaoCobertura,
  rotuloMes,
  rotuloProduto,
  serieMensal,
} from '@/lib/economia/apresentacao';
import { formatarMoeda } from '@/lib/formatar';

export function EconomiaPreco({ dados, agora }: { dados: Economia; agora: Date }) {
  const cobertura = fracaoCobertura(dados);
  const { linhas, mesParcial } = serieMensal(dados, agora);
  const { kpis } = dados;
  return (
    <div className="flex flex-col gap-6">
      {coberturaBaixa(dados) && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg border border-atencao/20 bg-atencao-suave px-4 py-2 text-sm font-medium text-atencao"
        >
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {AVISO_COBERTURA}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard rotulo="Gasto no período" valor={formatarMoeda(kpis.gasto)} rodape="Prime" />
        <KpiCard
          rotulo="Economia possível · conservadora"
          valor={formatarMoeda(kpis.economiaConservadora)}
          destaque={`${formatarPorcento(kpis.percentualConservadora)} do gasto`}
          tom="sucesso"
          rodape="Pagando o preço dos 25 % mais baratos da cidade"
        />
        <KpiCard
          rotulo="Economia possível · máxima"
          valor={formatarMoeda(kpis.economiaMaxima)}
          destaque={`${formatarPorcento(kpis.percentualMaxima)} do gasto`}
          tom="sucesso"
          rodape="Pagando o menor preço da cidade"
        />
        <KpiCard
          rotulo="Cobertura"
          valor={formatarPorcento(cobertura === null ? null : Math.round(cobertura * 1000) / 10)}
          rodape={`${dados.cobertura.comReferencia} de ${dados.cobertura.total} abastecimentos com preço de referência`}
        />
      </div>

      {dados.cobertura.total === 0 ? (
        <EstadoVazio
          titulo="Sem abastecimentos no período"
          descricao="Escolha outro período ou confira a carga do Prime."
        />
      ) : (
        <>
          <ChartCard
            titulo="Economia possível mês a mês"
            descricao="Por empresa e mês (o Prime não separa a economia por unidade)."
          >
            <GraficoBarras
              dados={linhas}
              config={CONFIG_ECONOMIA}
              rotulo="Economia possível por mês: conservadora e máxima"
              formato="moeda"
              chaveX="rotulo"
              series={['conservadora', 'maxima']}
              mesParcial={mesParcial}
            />
          </ChartCard>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold text-ink">
                <h2>Preço pago x posto mais barato da rede hoje · por cidade</h2>
              </CardTitle>
              <CardDescription>{rotuloMes(dados.mesCidade)} (último mês fechado)</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto px-2 sm:px-6">
              {dados.porCidade.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Sem abastecimentos em {rotuloMes(dados.mesCidade)}.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cidade</TableHead>
                      <TableHead>Combustível</TableHead>
                      <TableHead className="text-right">Litros no mês</TableHead>
                      <TableHead className="text-right">Preço médio pago</TableHead>
                      <TableHead className="text-right">Menor preço hoje</TableHead>
                      <TableHead>Posto mais barato</TableHead>
                      <TableHead className="text-right">Economia no mês</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dados.porCidade.map((c) => (
                      <TableRow key={`${c.cidade}|${c.combustivel}`}>
                        <TableCell className="font-medium">{c.cidade}</TableCell>
                        <TableCell>{rotuloProduto(c.combustivel)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatarLitros(c.litrosMes)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatarPrecoLitro(c.precoMedioPago)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatarPrecoLitro(c.menorPrecoHoje)}
                        </TableCell>
                        <TableCell>
                          {c.postoMaisBarato ?? (
                            <span className="text-muted-foreground">Sem preço da rede</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {c.economiaMes === null ? '—' : formatarMoeda(c.economiaMes)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
