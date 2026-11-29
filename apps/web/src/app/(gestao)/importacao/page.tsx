import type { Metadata } from 'next';
import { SemPermissaoImportacao, TelaImportacao } from '@/components/importacao/tela-importacao';
import { obterImportacaoApi } from '@/lib/importacao-api/cliente';
import { podeEditarMapa, podeImportar } from '@/lib/importacao-api/formulario';
import { carregarImportacao } from '@/lib/importacao-api/pagina';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Integrações e importação' };
export const dynamic = 'force-dynamic';

export default async function ImportacaoPage() {
  const sessao = await obterSessao();
  if (!podeImportar(sessao)) return <SemPermissaoImportacao />;
  const dados = await carregarImportacao(obterImportacaoApi('pagina'));
  return <TelaImportacao dados={dados} podeEditarMapa={podeEditarMapa(sessao)} />;
}
