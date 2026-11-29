// Perguntas de partida da tela vazia, por papel (a primeira lista que casar com a sessão), e os
// nomes das ferramentas para o indicador "consultando…".
import type { Role } from '@frota/auth';

const SUGESTOES: Partial<Record<Role, string[]>> = {
  gestor_filial: [
    'Nota da frota da minha filial',
    'Veículos bloqueados hoje',
    'Checklists pendentes da semana',
    'Gasto do mês por setor',
  ],
  gestao_frota: [
    'Gasto do mês por unidade',
    'Veículos bloqueados hoje',
    'Checklists pendentes da semana',
    'Ranking das filiais pela Nota da Frota',
  ],
  diretoria: [
    'Gasto do mês por unidade',
    'Ranking das filiais pela Nota da Frota',
    'Economia de combustível no ano',
    'Metas do mês por filial',
  ],
  financeiro: [
    'Gasto do mês por unidade',
    'Fechamento do mês passado',
    'Conciliação de km do mês',
    'Preço médio do diesel na rede',
  ],
  admin_ti: [
    'Gasto do mês por unidade',
    'Veículos bloqueados hoje',
    'Chamados abertos por categoria',
    'Checklists pendentes da semana',
  ],
};

const ORDEM: Role[] = ['gestao_frota', 'diretoria', 'financeiro', 'gestor_filial', 'admin_ti'];

export function sugestoesPorPapel(papeis: readonly Role[]): string[] {
  const papel = ORDEM.find((p) => papeis.includes(p));
  return papel ? (SUGESTOES[papel] ?? []) : [];
}

/** Nome da ferramenta (MCP, #99) para pessoas. */
const FERRAMENTAS: Record<string, string> = {
  gastos_por_periodo: 'os gastos do período',
  bloqueios_por_periodo: 'os bloqueios',
  economia_combustivel: 'a economia de combustível',
  opcoes_filtro: 'as empresas, unidades e setores',
  nota_da_frota: 'a Nota da Frota',
  metas_status: 'as metas',
  ranking_filiais: 'o ranking das filiais',
  precos_rede: 'os preços da rede',
  conciliacao_km: 'a conciliação de km',
  fechamento_mes: 'o fechamento do mês',
  checklists_semana: 'os checklists da semana',
  chamados_resumo: 'os chamados',
  buscar_veiculo: 'os veículos',
  ficha_veiculo: 'a ficha do veículo',
  abastecimentos_veiculo: 'os abastecimentos do veículo',
};

/** "Consultando os gastos do período…" (ferramenta desconhecida: "os dados da frota"). */
export function textoConsultando(nome: string | undefined): string {
  return `Consultando ${(nome && FERRAMENTAS[nome]) || 'os dados da frota'}…`;
}
