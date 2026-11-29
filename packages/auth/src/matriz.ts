// Matriz de acesso dos 4 níveis (issue #127, fonte da verdade). Cada linha é uma função do
// produto e os níveis que a fazem. O que tem escopo próprio é checado com `can()` (rbac.ts);
// o que depende só do nível usa `podeFuncao`. O teste de matriz.test.ts confere as duas
// coisas linha a linha. Restrição por dado ("do setor", "do grupo", "se liberado") é do
// backend (escopo.ts e services).
import type { Role, Scope } from './rbac';

export const FUNCOES = {
  entrar_celular_senha: 'Entrar com celular e senha',
  checklist_semanal: 'Fazer o checklist semanal',
  extrato_abastecimento: 'Ver extrato de abastecimento e postos',
  abrir_chamado: 'Abrir chamado com fotos',
  baixar_crlv: 'Baixar o CRLV',
  custo_por_km: 'Ver custo por km',
  painel: 'Painel, gastos e bloqueios',
  tratar_chamados: 'Tratar chamados no quadro',
  metas: 'Ver metas',
  pedir_emprestimo: 'Pedir veículo emprestado',
  autorizar_emprestimo: 'Autorizar empréstimo',
  indicar_checklist_emprestimo: 'Indicar quem faz o checklist do empréstimo',
  trocar_senha: 'Trocar a senha de alguém',
  cadastrar: 'Cadastrar pessoas e veículos',
  corrigir_cadastros: 'Corrigir cadastros',
  configurar_regras: 'Mudar regras, perguntas e departamentos',
  visao_propria: 'Montar uma visão própria',
  ranking_filiais: 'Ver melhores e piores filiais',
  antes_depois: 'Ver antes x depois',
  dados_prime: 'Ver dados reais (Prime)',
  filtrar_rede: 'Filtrar empresa, cidade e filial',
  assistente: 'Assistente de IA (/assistente e WhatsApp de gestores)',
  usuarios_integracoes: 'Usuários, Logto e integrações',
  fechar_mes: 'Gerar e fechar o mês e lançar orçamentos',
  aprovar_mes: 'Ver, aprovar e reabrir o fechamento',
} as const;
export type Funcao = keyof typeof FUNCOES;

const TODOS: readonly Role[] = ['condutor', 'gestor_filial', 'gestao_frota', 'diretoria'];
const GESTORES: readonly Role[] = ['gestor_filial', 'gestao_frota'];
const ANALISE: readonly Role[] = ['gestor_filial', 'gestao_frota', 'diretoria'];
const REDE: readonly Role[] = ['gestao_frota', 'diretoria'];
const SO_FROTA: readonly Role[] = ['gestao_frota'];

/** Quem faz cada função. */
export const MATRIZ: Record<Funcao, readonly Role[]> = {
  entrar_celular_senha: TODOS,
  checklist_semanal: ['condutor'],
  extrato_abastecimento: ['condutor', 'gestor_filial', 'gestao_frota'],
  abrir_chamado: ['condutor', 'gestor_filial', 'gestao_frota'],
  baixar_crlv: ['condutor', 'gestao_frota'],
  custo_por_km: ANALISE,
  painel: ANALISE,
  tratar_chamados: GESTORES,
  metas: ANALISE,
  pedir_emprestimo: GESTORES,
  autorizar_emprestimo: SO_FROTA,
  indicar_checklist_emprestimo: GESTORES,
  trocar_senha: GESTORES,
  cadastrar: SO_FROTA,
  corrigir_cadastros: SO_FROTA,
  configurar_regras: SO_FROTA,
  visao_propria: SO_FROTA,
  ranking_filiais: REDE,
  antes_depois: REDE,
  dados_prime: ANALISE,
  filtrar_rede: REDE,
  assistente: ANALISE,
  usuarios_integracoes: SO_FROTA,
  fechar_mes: SO_FROTA,
  aprovar_mes: ['diretoria'],
};

/**
 * Escopo que implementa a função na API e no web (`can()`). Sem entrada = regra só de nível
 * (`podeFuncao`) ou mista (CRLV: `documentos:ler` para a gestão, link liberado para quem dirige).
 */
export const ESCOPO_DA_FUNCAO: Partial<Record<Funcao, Scope>> = {
  checklist_semanal: 'checklists:criar',
  extrato_abastecimento: 'abastecimentos:ler',
  abrir_chamado: 'chamados:criar',
  custo_por_km: 'painel:ler',
  painel: 'painel:ler',
  tratar_chamados: 'chamados:gerir',
  metas: 'painel:ler',
  trocar_senha: 'acessos:resetar',
  cadastrar: 'veiculos:editar',
  corrigir_cadastros: 'veiculos:editar',
  configurar_regras: 'veiculos:editar',
  dados_prime: 'painel:ler',
  usuarios_integracoes: 'usuarios:gerir',
  fechar_mes: 'fechamento:gerar',
  aprovar_mes: 'fechamento:aprovar',
};

/** Algum dos papéis faz a função (papel legado ou desconhecido não conta). */
export function podeFuncao(papeis: readonly string[] | null | undefined, funcao: Funcao): boolean {
  const permitidos = MATRIZ[funcao] as readonly string[];
  return !!papeis?.some((p) => permitidos.includes(p));
}
