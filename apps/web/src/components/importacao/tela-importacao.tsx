// Tela /importacao montada a partir dos dados da página: cabeçalho, cartões das fontes,
// fluxo de importação, mapa de unidades, colunas esperadas e histórico. Estados de sem
// permissão, erro da API e carregando (loading.tsx) ficam aqui também.
import { EstadoVazio, PaginaCabecalho, Skeleton } from '@frota/ui';
import { SEM_PERMISSAO_IMPORTAR } from '@/lib/importacao-api/formulario';
import type { DadosImportacao } from '@/lib/importacao-api/pagina';
import { CartoesFontes } from './cartoes-fontes';
import { ColunasEsperadas } from './colunas-esperadas';
import { FluxoImportacao } from './fluxo-importacao';
import { HistoricoImportacoes } from './historico-importacoes';
import { MapaUnidades } from './mapa-unidades';

export const TITULO = 'Integrações e importação';
const SUBTITULO =
  'Planilhas do cliente com prévia de erros por linha antes de gravar. O Prime chega pelo importar:prime.';

function Cabecalho() {
  return <PaginaCabecalho titulo={TITULO} subtitulo={SUBTITULO} />;
}

export function SemPermissaoImportacao() {
  return (
    <>
      <Cabecalho />
      <EstadoVazio
        titulo={SEM_PERMISSAO_IMPORTAR}
        descricao="Importar é tarefa da gestão de frota e da TI."
      />
    </>
  );
}

export function ImportacaoCarregando() {
  return (
    <>
      <Cabecalho />
      <p role="status" className="text-sm text-muted-foreground">
        Carregando importações…
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-36 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </>
  );
}

export function TelaImportacao({
  dados,
  podeEditarMapa,
}: {
  dados: DadosImportacao;
  podeEditarMapa: boolean;
}) {
  if (dados.erro) {
    return (
      <>
        <Cabecalho />
        <div role="alert">
          <EstadoVazio titulo="Não foi possível falar com a API" descricao={dados.erro} />
        </div>
        <ColunasEsperadas />
      </>
    );
  }
  return (
    <>
      <Cabecalho />
      <CartoesFontes ultimas={dados.ultimas} />
      <FluxoImportacao empresas={dados.empresas} filiais={dados.filiais} />
      <MapaUnidades
        filiais={dados.filiais}
        podeEditar={podeEditarMapa}
        erro={dados.erroEstrutura}
      />
      <ColunasEsperadas />
      <HistoricoImportacoes itens={dados.historico} />
    </>
  );
}
