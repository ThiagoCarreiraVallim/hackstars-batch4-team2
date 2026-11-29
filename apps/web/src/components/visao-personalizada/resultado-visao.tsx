'use client';

// Resultado da visão: título, total, gráfico conforme o tipo, tabela dinâmica, exportação CSV
// e a origem dos dados da C3 no rodapé.
import {
  AvisoSimulado,
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  EstadoVazio,
} from '@frota/ui';
import { DownloadIcon } from 'lucide-react';
import type { ConfigVisao } from '@/lib/visao-personalizada/config';
import { nomeDoCsv, paraCsv, tituloDaVisao } from '@/lib/visao-personalizada/csv';
import { formatarMedida, formatarTotal, formatoGrafico } from '@/lib/visao-personalizada/formato';
import { dadosDoGrafico } from '@/lib/visao-personalizada/graficos';
import type { DadosVisao, OrigemGastos, Pivo } from '@/lib/visao-personalizada/pivo';
import { GraficoVisao } from './grafico-visao';
import { TabelaVisao } from './tabela-visao';

const ORIGEM: Record<string, string> = {
  prime: 'Prime',
  planilha: 'planilha',
  simulado: 'simulado',
};

/** "Combustível: Prime · Manutenção: planilha · Locação: simulado". */
export function textoOrigem(dados: DadosVisao): string {
  if (dados.fonte === 'bloqueios') return 'Bloqueios: Prime';
  const o: OrigemGastos = dados.origem ?? {
    combustivel: 'prime',
    manutencao: 'simulado',
    locacao: 'simulado',
  };
  return `Combustível: ${ORIGEM[o.combustivel]} · Manutenção: ${ORIGEM[o.manutencao]} · Locação: ${ORIGEM[o.locacao]}`;
}

function temSimulado(dados: DadosVisao, config: ConfigVisao): boolean {
  if (dados.fixture) return true;
  if (config.indicador !== 'gasto' || !dados.origem) return false;
  return dados.origem.manutencao === 'simulado' || dados.origem.locacao === 'simulado';
}

function baixarCsv(pivo: Pivo, config: ConfigVisao, dados: DadosVisao) {
  const blob = new Blob([paraCsv(pivo, config, dados)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeDoCsv(config);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ResultadoVisao({
  pivo,
  config,
  dados,
}: {
  pivo: Pivo;
  config: ConfigVisao;
  dados: DadosVisao;
}) {
  const titulo = tituloDaVisao(config);
  const vazio = pivo.linhas.length === 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
          <h2>{titulo}</h2>
          {!vazio && (
            <Badge variant="info" className="tabular-nums">
              {`${formatarTotal(config.indicador, pivo.total)} no total`}
            </Badge>
          )}
        </CardTitle>
        <CardAction>
          <Button
            type="button"
            variant="outline"
            disabled={vazio}
            onClick={() => baixarCsv(pivo, config, dados)}
          >
            <DownloadIcon aria-hidden="true" />
            Exportar CSV
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {vazio ? (
          <EstadoVazio titulo="Nenhum dado com estes filtros." className="py-8" />
        ) : (
          <>
            <GraficoVisao
              grafico={dadosDoGrafico(pivo, config, dados)}
              formato={formatoGrafico(config.indicador)}
              rotulo={titulo}
              formatarValor={(v) => formatarMedida(config.indicador, v)}
            />
            <TabelaVisao pivo={pivo} config={config} dados={dados} />
          </>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{textoOrigem(dados)}</span>
        {temSimulado(dados, config) && (
          <AvisoSimulado
            texto={dados.fixture ? 'dados simulados (amostra sintética)' : 'parte simulada'}
          />
        )}
      </CardFooter>
    </Card>
  );
}
