import { EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import {
  FiltrosVeiculos,
  KpisVeiculos,
  PaginacaoVeiculos,
  TabelaVeiculos,
  type FiltrosLista,
} from '@/components/veiculos/lista-veiculos';
import { ErroApi } from '@/components/veiculos/estados';
import { exigirEscopo } from '@/lib/permissao';
import { carregarLista } from '@/lib/veiculos-api/paginas';

export const metadata: Metadata = { title: 'Veículos' };
export const dynamic = 'force-dynamic';

export default async function VeiculosPage({
  searchParams,
}: {
  searchParams: Promise<FiltrosLista>;
}) {
  const { permitido } = await exigirEscopo('veiculos:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê veículos." />;

  const filtros = await searchParams;
  const r = await carregarLista(filtros);
  if (!r.ok) return <ErroApi mensagem={r.erro} href={r.tentarDeNovo} />;

  return (
    <>
      <PaginaCabecalho
        titulo="Veículos"
        subtitulo={`${r.kpis.total} veículo${r.kpis.total === 1 ? '' : 's'} · dados do Prime e do sistema`}
      />
      <KpisVeiculos kpis={r.kpis} />
      <FiltrosVeiculos chips={r.chips} filtros={filtros} />
      <TabelaVeiculos pagina={r.pagina} semana={r.semana} />
      <PaginacaoVeiculos pagina={r.pagina} filtros={filtros} />
      <p className="text-sm text-muted-foreground">
        Clique num veículo para ver a ficha completa e os históricos.
      </p>
    </>
  );
}
