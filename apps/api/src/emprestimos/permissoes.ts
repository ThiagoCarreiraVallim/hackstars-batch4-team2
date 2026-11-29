// Quem pode o quê no empréstimo (F01, #45). Papéis da sessão (Logto) + setores do gestor
// (C4: `usuario_departamentos`; sem setor = a filial inteira). A sessão DESENVOLVIMENTO
// (AUTH_DISABLED=1, só fora de produção) age como todos os papéis.
import { acaoValida, type EmprestimoSituacao } from '@frota/domain';
import { DESENVOLVIMENTO, type Autenticado } from '../auth/usuario-atual';
import type { AcaoPermitida } from './emprestimos.schema';

export interface Perfil {
  dev: boolean;
  servico: boolean;
  frota: boolean;
  gestor: boolean;
}

export function perfil(u: Autenticado): Perfil {
  const dev = u === DESENVOLVIMENTO;
  const tem = (p: string) => dev || (u.tipo === 'pessoa' && u.papeis.includes(p));
  return {
    dev,
    servico: u.tipo === 'servico',
    frota: tem('gestao_frota'),
    gestor: tem('gestor_filial'),
  };
}

/**
 * Lê todos os empréstimos (gestor de frota e o token de serviço). A diretoria não entra em
 * empréstimos (matriz do #127).
 */
export function veTudo(p: Perfil): boolean {
  return p.dev || p.servico || p.frota;
}

/** Pede veículo emprestado: gestor de departamento (nos setores dele) e gestor de frota. */
export function podePedir(p: Perfil): boolean {
  return p.gestor || p.frota;
}

/** Setor = filial + departamento. */
export interface Setor {
  filialId: string;
  departamentoId: string;
}

/** O gestor de filial cuida deste setor (sem setores marcados = a filial inteira). */
export function cuidaDoSetor(u: Autenticado, s: Setor): boolean {
  if (u === DESENVOLVIMENTO) return true;
  if (!perfil(u).gestor || !u.filialId || u.filialId !== s.filialId) return false;
  return u.departamentoIds.length === 0 || u.departamentoIds.includes(s.departamentoId);
}

/** Campos do empréstimo que as regras de permissão leem. */
export interface EmprestimoParaPermissao {
  situacao: EmprestimoSituacao;
  filialId: string;
  departamentoOrigemId: string;
  filialDestinoId: string;
  departamentoDestinoId: string;
  solicitadoPor: string | null;
}

export const origem = (e: EmprestimoParaPermissao): Setor => ({
  filialId: e.filialId,
  departamentoId: e.departamentoOrigemId,
});
export const destino = (e: EmprestimoParaPermissao): Setor => ({
  filialId: e.filialDestinoId,
  departamentoId: e.departamentoDestinoId,
});

export function ehSolicitante(u: Autenticado, e: EmprestimoParaPermissao): boolean {
  return Boolean(u.usuarioId && e.solicitadoPor === u.usuarioId);
}

/** O gestor de filial vê o empréstimo se a origem ou o destino é setor dele. */
export function podeVer(u: Autenticado, e: EmprestimoParaPermissao): boolean {
  return (
    veTudo(perfil(u)) ||
    cuidaDoSetor(u, origem(e)) ||
    cuidaDoSetor(u, destino(e)) ||
    ehSolicitante(u, e)
  );
}

/**
 * Responsável pelo checklist de saída: o gestor do setor dono; se o setor não tem gestor
 * cadastrado, o Gestor de Frota.
 */
export function responsavelSaida(
  u: Autenticado,
  e: EmprestimoParaPermissao,
  origemTemGestor: boolean,
): boolean {
  const p = perfil(u);
  return p.dev || cuidaDoSetor(u, origem(e)) || (!origemTemGestor && p.frota);
}

/** Responsável pela devolução: o gestor do setor destino ou quem pediu. */
export function responsavelDevolucao(u: Autenticado, e: EmprestimoParaPermissao): boolean {
  return perfil(u).dev || cuidaDoSetor(u, destino(e)) || ehSolicitante(u, e);
}

export function podeCancelar(u: Autenticado, e: EmprestimoParaPermissao): boolean {
  const p = perfil(u);
  return p.dev || p.frota || ehSolicitante(u, e);
}

/** Botões da tela: só o que a situação aceita e a sessão pode. */
export function acoesPermitidas(
  u: Autenticado,
  e: EmprestimoParaPermissao,
  origemTemGestor: boolean,
): AcaoPermitida[] {
  const p = perfil(u);
  const acoes: AcaoPermitida[] = [];
  if (p.frota && acaoValida(e.situacao, 'autorizar')) acoes.push('autorizar', 'recusar');
  if (acaoValida(e.situacao, 'designar_saida') && responsavelSaida(u, e, origemTemGestor))
    acoes.push('designar_saida');
  if (acaoValida(e.situacao, 'pedir_devolucao') && responsavelDevolucao(u, e))
    acoes.push('pedir_devolucao');
  if (acaoValida(e.situacao, 'cancelar') && podeCancelar(u, e)) acoes.push('cancelar');
  return acoes;
}
