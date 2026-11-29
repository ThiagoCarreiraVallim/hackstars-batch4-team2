import { can } from '@frota/auth';
import { EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { TelaConciliacao } from '@/components/conciliacao/tela-conciliacao';
import { EstadoErro } from '@/components/metas/estado-erro';
import { aprovarConciliacaoAcao } from '@/lib/conciliacao/acoes';
import { carregarConciliacao, lerFiltros, mesesRecentes, type Busca } from '@/lib/conciliacao/tela';
import { FILTRO_GLOBAL_VAZIO, comFiltroGlobal } from '@/lib/filtro-global/estado';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Conciliação de km' };
export const dynamic = 'force-dynamic';

export default async function ConciliacaoPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê a conciliação." />;
  const agora = new Date();
  const filtros = lerFiltros(await searchParams, agora);
  const carga = await carregarConciliacao(obterIndicadoresApi('pagina'), filtros);
  if (!carga.ok)
    return (
      <>
        <PaginaCabecalho titulo="Conciliação de km" />
        <EstadoErro
          href={comFiltroGlobal(
            `/conciliacao?mes=${filtros.mes}`,
            filtros.global ?? FILTRO_GLOBAL_VAZIO,
          )}
          detalhe={carga.erro}
        />
      </>
    );
  return (
    <TelaConciliacao
      dados={carga.dados}
      filtros={filtros}
      meses={mesesRecentes(agora)}
      podeAprovar={can(sessao, 'fechamento:gerar')}
      acaoAprovar={aprovarConciliacaoAcao}
    />
  );
}
