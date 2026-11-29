// Aba "Veículos" (gestão de frota): tabela com placa, modelo, filial, setor, frota, combustível,
// hodômetro e CRLV, "Corrigir" e "Baixar CRLV".
import {
  Badge,
  Button,
  EstadoVazio,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  buttonVariants,
} from '@frota/ui';
import { hrefAba, lerPagina } from '@/lib/cadastro/abas';
import type { CadastroApi, ListaVeiculos, Opcao, OpcaoSetor } from '@/lib/cadastro/api';
import { formatarKm, formatarPlaca } from '@/lib/formatar';
import { CorrigirVeiculo } from '../corrigir';
import { Paginacao } from './paginacao';

const COMBUSTIVEL: Record<string, string> = {
  flex: 'Flex',
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
};

export function TabelaVeiculos({
  lista,
  filiais,
  setores,
}: {
  lista: ListaVeiculos;
  filiais: Opcao[];
  setores: OpcaoSetor[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Placa</TableHead>
          <TableHead>Modelo</TableHead>
          <TableHead>Filial</TableHead>
          <TableHead>Setor</TableHead>
          <TableHead>Frota</TableHead>
          <TableHead>Combustível</TableHead>
          <TableHead>Hodômetro</TableHead>
          <TableHead>CRLV</TableHead>
          <TableHead className="sr-only">Ações</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lista.itens.map((v) => (
          <TableRow key={v.id}>
            <TableCell className="font-medium tabular-nums">{formatarPlaca(v.placa)}</TableCell>
            <TableCell>
              {v.marca} {v.modelo}
            </TableCell>
            <TableCell>{v.filial}</TableCell>
            <TableCell>{v.setor ?? '—'}</TableCell>
            <TableCell>{v.frota === 'propria' ? 'Próprio' : 'Locado'}</TableCell>
            <TableCell>{v.combustivel ? COMBUSTIVEL[v.combustivel] : '—'}</TableCell>
            <TableCell className="tabular-nums">{formatarKm(v.kmAtual)}</TableCell>
            <TableCell>
              {v.crlvDisponivel ? (
                <Badge variant="ok">
                  liberado{v.crlvValidade ? ` · até ${v.crlvValidade}` : ''}
                </Badge>
              ) : (
                <Badge variant="neutro">não liberado</Badge>
              )}
            </TableCell>
            <TableCell className="flex gap-2">
              <CorrigirVeiculo veiculo={v} filiais={filiais} setores={setores} />
              <a
                href={`/veiculos/${v.id}/crlv`}
                className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'min-h-11' })}
              >
                Baixar CRLV
              </a>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export async function AbaVeiculos({
  api,
  busca,
}: {
  api: CadastroApi;
  busca: Record<string, string | undefined>;
}) {
  const filtro = { busca: busca.busca?.trim() || undefined, pagina: lerPagina(busca.pagina) };
  let dados;
  try {
    const [lista, filiais, setores] = await Promise.all([
      api.veiculos(filtro),
      api.filiais(),
      api.setores().catch(() => []),
    ]);
    dados = { lista, filiais, setores };
  } catch {
    return (
      <EstadoVazio
        titulo="Falha ao carregar"
        descricao="Não foi possível carregar. Tente de novo."
      />
    );
  }
  const { lista, filiais, setores } = dados;
  return (
    <div className="flex flex-col gap-4">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="aba" value="veiculos" />
        <div className="flex flex-col gap-2">
          <Label htmlFor="busca-veiculos">Buscar</Label>
          <Input
            id="busca-veiculos"
            name="busca"
            defaultValue={filtro.busca}
            placeholder="Placa, modelo, setor ou unidade"
            className="h-11 w-72"
          />
        </div>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>
      <p className="text-sm tabular-nums" role="status">
        {lista.total} veículos
      </p>
      {lista.itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum veículo" descricao="Nenhum veículo com esses filtros." />
      ) : (
        <TabelaVeiculos lista={lista} filiais={filiais} setores={setores} />
      )}
      <Paginacao
        pagina={lista.pagina}
        total={lista.total}
        porPagina={lista.porPagina}
        href={(pagina) => hrefAba('veiculos', { ...filtro, pagina })}
      />
    </div>
  );
}
