import { PRODUTOS_POSTO } from '@frota/domain';
import {
  AvisoSimulado,
  Button,
  Card,
  DataTable,
  EmptyState,
  OrigemBadge,
  PageHeader,
  SelectField,
  buttonClassName,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CIDADES_REDE, PRODUTO_ROTULOS, listarPrecosRede, type LinhaPrecoRede } from '@/lib/dados';
import { formatarDataHora, formatarMoeda } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Preços da rede' };
export const dynamic = 'force-dynamic';

const preco = (p: LinhaPrecoRede, produto: keyof LinhaPrecoRede['precos']) => {
  const v = p.precos[produto];
  return v ? formatarMoeda(v) : <span className="text-muted">não vende</span>;
};

export default async function PrecosRedePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EmptyState titulo="Sem permissão" descricao="Seu perfil não vê os preços da rede." />;

  const filtro = await searchParams;
  const postos = await listarPrecosRede(filtro);
  const todos = { valor: '', rotulo: 'Todos' };

  return (
    <>
      <PageHeader
        titulo="Preços da rede"
        subtitulo="Postos credenciados no Prime e o preço que cada um informou · com produto, do mais barato ao mais caro"
        acoes={<AvisoSimulado />}
      />
      <Card>
        <form method="get" className="grid gap-4 md:grid-cols-4 md:items-end">
          <SelectField
            id="produto"
            name="produto"
            rotulo="Produto"
            defaultValue={filtro.produto ?? ''}
            opcoes={[
              todos,
              ...PRODUTOS_POSTO.filter((p) => p !== 'diesel').map((p) => ({
                valor: p,
                rotulo: PRODUTO_ROTULOS[p],
              })),
            ]}
          />
          <SelectField
            id="cidade"
            name="cidade"
            rotulo="Cidade"
            defaultValue={filtro.cidade ?? ''}
            opcoes={[
              { valor: '', rotulo: 'Todas' },
              ...CIDADES_REDE.map((c) => ({ valor: c, rotulo: c })),
            ]}
          />
          <div className="flex gap-2">
            <Button type="submit">Filtrar</Button>
            <Link href="/precos-rede" className={buttonClassName('ghost')}>
              Limpar
            </Link>
          </div>
        </form>
      </Card>
      <Card className="p-2">
        <DataTable<LinhaPrecoRede>
          legenda="Preços por posto"
          linhas={postos}
          chaveLinha={(p) => p.id}
          vazio="Nenhum posto com esse filtro."
          colunas={[
            {
              chave: 'posto',
              titulo: 'Posto',
              render: (p) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{p.nome}</span>
                  <span className="text-xs text-muted">{p.horario}</span>
                </span>
              ),
            },
            { chave: 'cidade', titulo: 'Cidade', render: (p) => p.cidade },
            {
              chave: 'gasolina',
              titulo: 'Gasolina',
              alinhar: 'direita',
              render: (p) => preco(p, 'gasolina'),
            },
            {
              chave: 'etanol',
              titulo: 'Etanol',
              alinhar: 'direita',
              render: (p) => preco(p, 'etanol'),
            },
            {
              chave: 'diesel_s10',
              titulo: 'Diesel S10',
              alinhar: 'direita',
              render: (p) => preco(p, 'diesel_s10'),
            },
            {
              chave: 'atualizado',
              titulo: 'Informado em',
              render: (p) => formatarDataHora(p.atualizadoEm),
            },
          ]}
        />
      </Card>
      <p className="flex items-center gap-2 text-sm text-muted">
        Fonte: <OrigemBadge origem="prime" atualizado="relatório Preços da Rede, 3x por dia" />
      </p>
    </>
  );
}
