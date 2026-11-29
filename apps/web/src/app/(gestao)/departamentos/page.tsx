import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  PaginaCabecalho,
} from '@frota/ui';
import type { Metadata } from 'next';
import { SetoresGestores } from '@/components/departamentos/setores-gestores';
import { TabelaDepartamentos } from '@/components/departamentos/tabela-departamentos';
import type { Departamento, GestorFilial } from '@/lib/departamentos/api';
import { obterDepartamentosApi } from '@/lib/departamentos/cliente';
import { exigirEscopo } from '@/lib/permissao';
import { ApiError } from '@/lib/usuarios/api';

export const metadata: Metadata = { title: 'Departamentos' };
export const dynamic = 'force-dynamic';

export default async function DepartamentosPage() {
  const { permitido } = await exigirEscopo('veiculos:editar');
  if (!permitido)
    return (
      <EstadoVazio
        titulo="Sem permissão"
        descricao="Só o Gestor de Frota altera os departamentos."
      />
    );

  const api = obterDepartamentosApi('pagina');
  let departamentos: Departamento[] = [];
  let gestores: GestorFilial[] = [];
  let erro: string | null = null;
  try {
    [departamentos, gestores] = await Promise.all([
      api.listar({ incluirInativos: true }),
      api.gestoresFilial(),
    ]);
  } catch (e) {
    erro = e instanceof ApiError ? e.message : 'Não foi possível carregar os departamentos.';
  }
  const ativos = departamentos.filter((d) => d.ativo).map(({ id, nome }) => ({ id, nome }));

  return (
    <>
      <PaginaCabecalho
        titulo="Departamentos"
        subtitulo="Usados nos cadastros, nas metas e nos filtros. Só o Gestor de Frota altera."
      />
      {erro ? (
        <EstadoVazio titulo="Falha ao carregar" descricao={erro} />
      ) : (
        <>
          <Card>
            <CardContent>
              {departamentos.length === 0 && (
                <p className="pb-3 text-sm text-muted-foreground">
                  Nenhum departamento ainda. Adicione o primeiro abaixo.
                </p>
              )}
              <TabelaDepartamentos departamentos={departamentos} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Setores dos gestores de filial</CardTitle>
              <CardDescription>Gestor sem setor marcado vê a filial inteira.</CardDescription>
            </CardHeader>
            <CardContent>
              <SetoresGestores gestores={gestores} departamentos={ativos} />
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
