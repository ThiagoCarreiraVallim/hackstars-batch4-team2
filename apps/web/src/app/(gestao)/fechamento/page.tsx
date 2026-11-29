import { can } from '@frota/auth';
import { EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { TelaFechamento } from '@/components/fechamento/tela-fechamento';
import { EstadoErro } from '@/components/metas/estado-erro';
import { fecharMesAcao, reabrirMesAcao } from '@/lib/fechamento/acoes';
import { carregarFechamento, lerFiltros, mesesDoSeletor, type Busca } from '@/lib/fechamento/tela';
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
  const filtros = lerFiltros(await searchParams, agora);
  const carga = await carregarFechamento(obterIndicadoresApi('pagina'), filtros);
  if (!carga.ok)
    return (
      <>
        <PaginaCabecalho titulo="Fechamento mensal" />
        <EstadoErro href={`/fechamento?mes=${filtros.mes}`} detalhe={carga.erro} />
      </>
    );
  return (
    <TelaFechamento
      dados={carga.dados}
      filtros={filtros}
      meses={mesesDoSeletor(agora)}
      podeFechar={podeFechar}
      podeReabrir={podeReabrir}
      acaoFechar={fecharMesAcao}
      acaoReabrir={reabrirMesAcao}
    />
  );
}
