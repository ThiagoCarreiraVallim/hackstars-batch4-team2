import { AbasNav, EstadoVazio, PaginaCabecalho, type LinkComponent } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EstadoErro } from '@/components/metas/estado-erro';
import { FiltroBarUrl } from '@/components/metas/filtro-bar-url';
import { OrcadoRealizadoCard } from '@/components/orcado-realizado';
import { AbaBloqueios, AbaFiliais, AbaGastos, AbaMetas } from '@/components/relatorios-abas';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { hrefCom, type Busca } from '@/lib/metas/filtros';
import { selectsDoFiltro } from '@/lib/metas/tela';
import { exigirEscopo } from '@/lib/permissao';
import { ABAS_RELATORIO, carregarRelatorios, lerAba } from '@/lib/relatorios/tela';

export const metadata: Metadata = { title: 'Relatórios' };
export const dynamic = 'force-dynamic';
const NextLink = Link as LinkComponent;

export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê os relatórios." />;
  const busca = await searchParams;
  const aba = lerAba(busca.aba);
  const tela = await carregarRelatorios(obterIndicadoresApi('pagina'), aba, busca, new Date());
  const href = (m: Record<string, string | undefined>) => hrefCom('/relatorios', busca, m);
  const abas = (
    <AbasNav
      rotulo="Relatórios"
      ativo={aba}
      Link={NextLink}
      itens={ABAS_RELATORIO.map((a) => ({ id: a.id, rotulo: a.rotulo, href: href({ aba: a.id }) }))}
    />
  );
  if (!tela.ok)
    return (
      <>
        <PaginaCabecalho titulo="Relatórios" />
        {abas}
        <EstadoErro href={href({})} detalhe={tela.erro} />
      </>
    );
  const { dados } = tela;
  return (
    <>
      <PaginaCabecalho titulo="Relatórios" subtitulo={tela.rotuloPeriodo} />
      {abas}
      <FiltroBarUrl
        periodo={tela.filtros.periodo}
        filtros={selectsDoFiltro(tela.opcoes, tela.filtros, {
          comDepartamento: aba !== 'orcamento',
        })}
      />
      {dados.aba === 'gastos' && (
        <AbaGastos dados={dados.gastos} rotuloPeriodo={tela.rotuloPeriodo} />
      )}
      {dados.aba === 'filiais' && <AbaFiliais linhas={dados.filiais} />}
      {dados.aba === 'orcamento' && <OrcadoRealizadoCard dados={dados.orcado} />}
      {dados.aba === 'metas' && <AbaMetas linhas={dados.metas} />}
      {dados.aba === 'bloqueios' && (
        <AbaBloqueios dados={dados.bloqueios} rotuloPeriodo={tela.rotuloPeriodo} />
      )}
    </>
  );
}
