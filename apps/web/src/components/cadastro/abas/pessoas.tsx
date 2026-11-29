// Aba "Pessoas" (gestão de frota): busca, filtro de pendência, contador, tabela com celular
// mascarado e o botão "Corrigir".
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
} from '@frota/ui';
import { hrefAba, lerPagina } from '@/lib/cadastro/abas';
import type { CadastroApi, ListaPessoas, Opcao, OpcaoSetor } from '@/lib/cadastro/api';
import { CorrigirPessoa } from '../corrigir';
import { Paginacao } from './paginacao';

export const PENDENCIAS = [
  { valor: '', rotulo: 'Todas as pessoas' },
  { valor: 'sem_celular', rotulo: 'Sem celular' },
  { valor: 'cnh_vencida', rotulo: 'CNH vencida' },
];

export function TabelaPessoas({
  lista,
  filiais,
  setores,
  setoresGestor = [],
}: {
  lista: ListaPessoas;
  filiais: Opcao[];
  setores: OpcaoSetor[];
  setoresGestor?: Opcao[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nome</TableHead>
          <TableHead>Nível</TableHead>
          <TableHead>Filial</TableHead>
          <TableHead>Setor</TableHead>
          <TableHead>Celular</TableHead>
          <TableHead>CNH</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead className="sr-only">Ação</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lista.itens.map((p) => (
          <TableRow key={p.id}>
            <TableCell>
              <span className="font-medium">{p.nome}</span>
              {p.cargo && <span className="block text-xs text-muted-foreground">{p.cargo}</span>}
            </TableCell>
            <TableCell>{p.nivel}</TableCell>
            <TableCell>{p.filial}</TableCell>
            <TableCell>{p.setor ?? '—'}</TableCell>
            <TableCell className="tabular-nums">
              {p.celulares.length ? (
                p.celulares.join(', ')
              ) : p.semCelular ? (
                <Badge variant="atencao">sem celular</Badge>
              ) : (
                '—'
              )}
            </TableCell>
            <TableCell className="tabular-nums">
              {p.cnhValidade ?? '—'} {p.cnhVencida && <Badge variant="critico">vencida</Badge>}
            </TableCell>
            <TableCell>
              <Badge variant={p.situacao === 'ativo' ? 'ok' : 'neutro'}>
                {p.situacao === 'ativo' ? 'Ativo' : 'Inativo'}
              </Badge>
            </TableCell>
            <TableCell>
              <CorrigirPessoa
                pessoa={p}
                filiais={filiais}
                setores={setores}
                setoresGestor={setoresGestor}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export async function AbaPessoas({
  api,
  busca,
}: {
  api: CadastroApi;
  busca: Record<string, string | undefined>;
}) {
  const filtro = {
    busca: busca.busca?.trim() || undefined,
    pendencia: PENDENCIAS.some((p) => p.valor && p.valor === busca.pendencia)
      ? busca.pendencia
      : undefined,
    pagina: lerPagina(busca.pagina),
  };
  let dados;
  try {
    const [lista, filiais, setores, setoresGestor] = await Promise.all([
      api.pessoas(filtro),
      api.filiais(),
      api.setores().catch(() => []),
      api.setoresGestor().catch(() => []),
    ]);
    dados = { lista, filiais, setores, setoresGestor };
  } catch {
    return (
      <EstadoVazio
        titulo="Falha ao carregar"
        descricao="Não foi possível carregar. Tente de novo."
      />
    );
  }
  const { lista, filiais, setores, setoresGestor } = dados;
  return (
    <div className="flex flex-col gap-4">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="aba" value="pessoas" />
        <div className="flex flex-col gap-2">
          <Label htmlFor="busca-pessoas">Buscar</Label>
          <Input
            id="busca-pessoas"
            name="busca"
            defaultValue={filtro.busca}
            placeholder="Nome, cargo, setor ou unidade"
            className="h-11 w-72"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="pendencia">Pendência</Label>
          <select
            id="pendencia"
            name="pendencia"
            defaultValue={filtro.pendencia ?? ''}
            className="h-11 rounded-md border border-input bg-card px-3 text-sm"
          >
            {PENDENCIAS.map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.rotulo}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>
      <p className="text-sm" role="status">
        <strong className="tabular-nums">{lista.pendencias.comPendencia}</strong> pessoas com
        pendência ({lista.pendencias.semCelular} sem celular · {lista.pendencias.cnhVencida} com CNH
        vencida) · {lista.total} na lista
      </p>
      {lista.itens.length === 0 ? (
        <EstadoVazio titulo="Ninguém por aqui" descricao="Nenhuma pessoa com esses filtros." />
      ) : (
        <TabelaPessoas
          lista={lista}
          filiais={filiais}
          setores={setores}
          setoresGestor={setoresGestor}
        />
      )}
      <Paginacao
        pagina={lista.pagina}
        total={lista.total}
        porPagina={lista.porPagina}
        href={(pagina) => hrefAba('pessoas', { ...filtro, pagina })}
      />
    </div>
  );
}
