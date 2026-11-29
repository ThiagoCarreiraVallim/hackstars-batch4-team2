import { PRODUTOS_POSTO } from '@frota/domain';
import {
  Button,
  EstadoVazio,
  OrigemBadge,
  PaginaCabecalho,
  Secao,
  SelectField,
  buttonVariants,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EstadoErro } from '@/components/metas/estado-erro';
import { TabelaPrecosRede } from '@/components/precos-rede/tabela-precos';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { exigirEscopo } from '@/lib/permissao';
import { PRODUTO_ROTULOS, carregarPrecosRede, diaBr } from '@/lib/precos-rede/tela';

export const metadata: Metadata = { title: 'Preços da rede' };
export const dynamic = 'force-dynamic';

export default async function PrecosRedePage({
  searchParams,
}: {
  searchParams: Promise<{ produto?: string; cidade?: string }>;
}) {
  // #127: postos e preços ficam com quem vê o extrato de abastecimento (sem a diretoria)
  const { permitido } = await exigirEscopo('abastecimentos:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê os preços da rede." />;

  const filtro = await searchParams;
  const tela = await carregarPrecosRede(obterIndicadoresApi('pagina'), filtro);
  const cabecalho = (
    <PaginaCabecalho
      titulo="Preços da rede"
      subtitulo="Postos credenciados no Prime: menor preço, média e o posto mais barato de cada cidade e combustível"
    />
  );
  if (!tela.ok)
    return (
      <>
        {cabecalho}
        <EstadoErro href="/precos-rede" detalhe={tela.erro} />
      </>
    );
  if (!tela.temDados)
    return (
      <>
        {cabecalho}
        <EstadoVazio
          titulo="Nenhum preço da rede ainda."
          descricao="Os preços chegam com o relatório Preços da Rede do Prime (Importação) ou pela correção manual no Cadastro › Postos e preços."
        />
      </>
    );

  return (
    <>
      {cabecalho}
      <Secao>
        <form method="get" className="grid gap-4 md:grid-cols-4 md:items-end">
          <SelectField
            id="produto"
            name="produto"
            rotulo="Combustível"
            defaultValue={filtro.produto ?? ''}
            opcoes={[
              { valor: '', rotulo: 'Todos' },
              ...PRODUTOS_POSTO.map((p) => ({ valor: p, rotulo: PRODUTO_ROTULOS[p] })),
            ]}
          />
          <SelectField
            id="cidade"
            name="cidade"
            rotulo="Cidade"
            defaultValue={filtro.cidade ?? ''}
            opcoes={[
              { valor: '', rotulo: 'Todas' },
              ...tela.cidades.map((c) => ({ valor: c, rotulo: c })),
            ]}
          />
          <div className="flex gap-2">
            <Button type="submit">Filtrar</Button>
            <Link href="/precos-rede" className={buttonVariants({ variant: 'outline' })}>
              Limpar
            </Link>
          </div>
        </form>
      </Secao>
      <Secao className="p-2">
        <TabelaPrecosRede linhas={tela.linhas} />
      </Secao>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        Fonte:{' '}
        <OrigemBadge
          origem="prime"
          atualizado={
            tela.ultimaColeta
              ? `relatório Preços da Rede, coleta de ${diaBr(tela.ultimaColeta)}`
              : 'relatório Preços da Rede'
          }
        />
      </p>
    </>
  );
}
