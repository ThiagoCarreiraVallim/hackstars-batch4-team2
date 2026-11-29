// Tabela "Preços da rede" por cidade e combustível (#91): menor preço, média, posto mais
// barato e data da coleta, com a origem do dado (relatório do Prime ou correção manual).
import { Badge, DataTable } from '@frota/ui';
import { formatarMoeda } from '@/lib/formatar';
import { PRODUTO_ROTULOS, diaBr, type PrecoRede } from '@/lib/precos-rede/tela';

const chave = (p: PrecoRede) => `${p.cidade ?? '-'}:${p.produto}`;

export function TabelaPrecosRede({ linhas }: { linhas: PrecoRede[] }) {
  return (
    <DataTable<PrecoRede>
      legenda="Preços por cidade e combustível"
      linhas={linhas}
      chaveLinha={chave}
      vazio="Nenhum preço com esse filtro."
      colunas={[
        {
          chave: 'cidade',
          titulo: 'Cidade',
          render: (p) =>
            p.cidade ? (
              <span className="font-semibold">
                {p.cidade}
                {p.uf ? ` · ${p.uf}` : ''}
              </span>
            ) : (
              <span className="text-muted-foreground">sem cidade</span>
            ),
        },
        { chave: 'produto', titulo: 'Combustível', render: (p) => PRODUTO_ROTULOS[p.produto] },
        {
          chave: 'menor',
          titulo: 'Menor preço',
          alinhar: 'direita',
          render: (p) => <strong className="tabular-nums">{formatarMoeda(p.menorPreco)}</strong>,
        },
        {
          chave: 'media',
          titulo: 'Média',
          alinhar: 'direita',
          render: (p) => <span className="tabular-nums">{formatarMoeda(p.mediaPreco)}</span>,
        },
        {
          chave: 'barato',
          titulo: 'Posto mais barato',
          render: (p) => (
            <span className="flex flex-col gap-0.5">
              <span>{p.maisBarato.nome}</span>
              {p.maisBarato.origem === 'manual' && (
                <Badge variant="info" className="w-fit">
                  preço corrigido no Cadastro
                </Badge>
              )}
            </span>
          ),
        },
        {
          chave: 'postos',
          titulo: 'Postos',
          alinhar: 'direita',
          render: (p) => <span className="tabular-nums">{p.postos}</span>,
        },
        {
          chave: 'coleta',
          titulo: 'Coleta',
          render: (p) => <span className="tabular-nums">{diaBr(p.coletadoEm)}</span>,
        },
      ]}
    />
  );
}
