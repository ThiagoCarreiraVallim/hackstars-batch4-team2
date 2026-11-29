// Carga das abas Filiais e Postos e preços (#70) no servidor. Os componentes de tela são
// client (./filiais e ./postos); erro da API vira estado vazio, sem derrubar a página.
import { EstadoVazio } from '@frota/ui';
import type { AbaFiliaisPostos } from '@/lib/cadastro/filiais-postos';
import type { FiliaisPostosApi } from '@/lib/cadastro/filiais-postos-api';
import { carregarAba } from '@/lib/cadastro/filiais-postos-dados';
import { AbaFiliais } from './filiais';
import { AbaPostos } from './postos';

export async function AbaFiliaisPostosCarregada({
  aba,
  api,
}: {
  aba: AbaFiliaisPostos;
  api: FiliaisPostosApi;
}) {
  const dados = await carregarAba(api, aba);
  if ('erro' in dados) return <EstadoVazio titulo="Falha ao carregar" descricao={dados.erro} />;
  return dados.aba === 'filiais' ? (
    <AbaFiliais filiais={dados.filiais} empresas={dados.empresas} />
  ) : (
    <AbaPostos postos={dados.postos} />
  );
}
