import { Card, CardContent, CardHeader, CardTitle, EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { FormPedido } from '@/components/emprestimos/form-pedido';
import { PedidosAutorizar } from '@/components/emprestimos/pedidos-autorizar';
import { TabelaEmprestimos } from '@/components/emprestimos/tabela-emprestimos';
import { obterDepartamentosApi } from '@/lib/departamentos/cliente';
import { obterEmprestimosApi } from '@/lib/emprestimos/cliente';
import { carregarPagina } from '@/lib/emprestimos/pagina';
import { visaoDaSessao } from '@/lib/emprestimos/tela';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Empréstimos de veículos' };
export const dynamic = 'force-dynamic';

export default async function EmprestimosPage() {
  const papeis = (await obterSessao())?.papeis ?? [];
  const cabecalho = (
    <PaginaCabecalho
      titulo="Empréstimos de veículos"
      subtitulo="Pedido pelo gestor do departamento, autorização do Gestor de Frota, checklist na saída e na devolução."
    />
  );
  if (!visaoDaSessao(papeis).ve)
    return (
      <>
        {cabecalho}
        <EstadoVazio
          titulo="Sem permissão"
          descricao="Os empréstimos ficam com os gestores de departamento, o Gestor de Frota e a diretoria."
        />
      </>
    );

  const carga = await carregarPagina(
    papeis,
    obterEmprestimosApi('pagina'),
    obterDepartamentosApi('pagina'),
  );
  if (!carga.ok)
    return (
      <>
        {cabecalho}
        <EstadoVazio titulo="Falha ao carregar" descricao={carga.erro} />
      </>
    );
  const d = carga.dados;

  return (
    <>
      {cabecalho}
      {d.pedido && <FormPedido {...d.pedido} />}
      <PedidosAutorizar pedidos={d.pendentes} />
      <Card>
        <CardHeader>
          <CardTitle>{d.titulo}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <TabelaEmprestimos emprestimos={d.emprestimos} equipes={d.equipes} />
        </CardContent>
      </Card>
    </>
  );
}
