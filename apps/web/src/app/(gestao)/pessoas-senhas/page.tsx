import { Button, EstadoVazio, Input, Label, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { TabelaAcessos } from '@/components/acesso/tabela-acessos';
import { ApiError, type Acesso } from '@/lib/acesso/api';
import { obterAcessosApi } from '@/lib/acesso/cliente';
import { avisoArea, ehGestorFilial, lerFiltros } from '@/lib/acesso/pessoas-senhas';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Pessoas e senhas' };
export const dynamic = 'force-dynamic';

export default async function PessoasSenhasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { sessao, permitido } = await exigirEscopo('acessos:resetar');
  if (!permitido || !sessao)
    return (
      <EstadoVazio
        titulo="Sem permissão"
        descricao="Só o gestor da filial e a gestão de frota resetam senhas."
      />
    );
  const gestorFilial = ehGestorFilial(sessao.papeis);
  const filtros = lerFiltros(await searchParams);
  const api = obterAcessosApi('pagina');
  let itens: Acesso[] = [];
  let filiais: { id: string; nome: string }[] = [];
  let erro: string | null = null;
  try {
    [itens, filiais] = await Promise.all([
      api.listar(filtros).then((l) => l.itens),
      gestorFilial ? Promise.resolve([]) : api.filiais().catch(() => []),
    ]);
  } catch (e) {
    erro = e instanceof ApiError ? e.message : 'Não foi possível carregar as pessoas.';
  }

  return (
    <>
      <PaginaCabecalho
        titulo="Pessoas e senhas"
        subtitulo="Gere a senha temporária de quem esqueceu ou ainda não tem acesso"
      />
      <p role="note" className="rounded-lg bg-info-suave p-3 text-sm text-info">
        {avisoArea(gestorFilial, itens)}
      </p>
      {!gestorFilial && (
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="filial_id">Filial</Label>
            <select
              id="filial_id"
              name="filial_id"
              defaultValue={filtros.filialId ?? ''}
              className="h-11 rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value="">Todas</option>
              {filiais.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="busca">Buscar</Label>
            <Input
              id="busca"
              name="busca"
              defaultValue={filtros.busca}
              placeholder="Nome da pessoa"
              className="h-11 w-64"
            />
          </div>
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
        </form>
      )}
      {erro ? (
        <EstadoVazio titulo="Falha ao carregar" descricao={erro} />
      ) : itens.length === 0 ? (
        <EstadoVazio titulo="Ninguém por aqui" descricao="Nenhuma pessoa encontrada na sua área." />
      ) : (
        <TabelaAcessos itens={itens} ehGestorFilial={gestorFilial} />
      )}
    </>
  );
}
