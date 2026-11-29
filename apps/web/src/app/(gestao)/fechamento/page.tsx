import { can } from '@frota/auth';
import { EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { TelaFechamento } from '@/components/fechamento/tela-fechamento';
import { EstadoErro } from '@/components/metas/estado-erro';
import { fecharMesAcao, reabrirMesAcao } from '@/lib/fechamento/acoes';
import {
  carregarFechamento,
  lerFiltros,
  mesesDoSeletor,
  recortarFechamento,
  type Busca,
} from '@/lib/fechamento/tela';
import { comFiltroGlobal } from '@/lib/filtro-global/estado';
import { filtroGlobalDaPagina } from '@/lib/filtro-global/opcoes';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Fechamento mensal' };
export const dynamic = 'force-dynamic';

export default async function FechamentoPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await obterSessao();
  const podeFechar = can(sessao, 'fechamento:gerar');
  const podeReabrir = can(sessao, 'fechamento:aprovar');
  if (!podeFechar && !podeReabrir)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê o fechamento." />;
  const agora = new Date();
  const busca = await searchParams;
  // empresa e unidade vêm do filtro global do topo (já ajustado à trava do gestor)
  const { filtro, opcoes } = await filtroGlobalDaPagina(busca);
  const filtros = { ...lerFiltros(busca, agora), global: filtro };
  const carga = await carregarFechamento(obterIndicadoresApi('pagina'), filtros);
  if (!carga.ok)
    return (
      <>
        <PaginaCabecalho titulo="Fechamento mensal" />
        <EstadoErro
          href={comFiltroGlobal(`/fechamento?mes=${filtros.mes}`, filtro)}
          detalhe={carga.erro}
        />
      </>
    );
  return (
    <TelaFechamento
      dados={recortarFechamento(carga.dados, filtro, opcoes.unidades)}
      filtros={filtros}
      meses={mesesDoSeletor(agora)}
      podeFechar={podeFechar}
      podeReabrir={podeReabrir}
      acaoFechar={fecharMesAcao}
      acaoReabrir={reabrirMesAcao}
    />
  );
}
