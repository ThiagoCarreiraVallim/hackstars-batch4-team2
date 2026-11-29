import { can } from '@frota/auth';
import { EstadoVazio } from '@frota/ui';
import type { Metadata } from 'next';
import { FichaPessoa, FichaPessoaIndisponivel } from '@/components/pessoas/ficha-pessoa';
import { obterOperacaoApi } from '@/lib/operacao-api/cliente';
import { carregarFichaPessoa, querRevelar } from '@/lib/operacao-api/pessoa';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Ficha da pessoa' };
export const dynamic = 'force-dynamic';

export default async function PessoaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { sessao, permitido } = await exigirEscopo('veiculos:ler');
  if (!permitido) return <EstadoVazio titulo="Sem permissão" />;
  const { id } = await params;
  const podeRevelar = can(sessao, 'dados_pessoais:ler');
  const revelar = podeRevelar && querRevelar(await searchParams);
  const base = `/pessoas/${encodeURIComponent(id)}`;
  const carga = await carregarFichaPessoa(obterOperacaoApi('pagina'), id, revelar);
  if (!carga.ok) return <FichaPessoaIndisponivel carga={carga} hrefTentar={base} />;
  return (
    <FichaPessoa
      ficha={carga.ficha}
      podeRevelar={podeRevelar}
      hrefRevelar={`${base}?revelar=1`}
      hrefOcultar={base}
    />
  );
}
