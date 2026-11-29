import { describe, expect, it } from 'vitest';
import { ESCOPO_DA_FUNCAO, FUNCOES, MATRIZ, podeFuncao, type Funcao } from './matriz';
import { ROLES, can, type Role } from './rbac';

// Cópia da matriz da issue #127 (✅ = 1, ❌ = 0), colunas na ordem
// Operacional (condutor), Gestor de departamento (gestor_filial), Gestor de frota
// (gestao_frota), Diretoria (diretoria). As 4 últimas linhas são as "funções fora da matriz".
const ESPERADO: [Funcao, [0 | 1, 0 | 1, 0 | 1, 0 | 1]][] = [
  ['entrar_celular_senha', [1, 1, 1, 1]],
  ['checklist_semanal', [1, 0, 0, 0]],
  ['extrato_abastecimento', [1, 1, 1, 0]],
  ['abrir_chamado', [1, 1, 1, 0]],
  ['baixar_crlv', [1, 0, 1, 0]],
  ['custo_por_km', [0, 1, 1, 1]],
  ['painel', [0, 1, 1, 1]],
  ['tratar_chamados', [0, 1, 1, 0]],
  ['metas', [0, 1, 1, 1]],
  ['pedir_emprestimo', [0, 1, 1, 0]],
  ['autorizar_emprestimo', [0, 0, 1, 0]],
  ['indicar_checklist_emprestimo', [0, 1, 1, 0]],
  ['trocar_senha', [0, 1, 1, 0]],
  ['cadastrar', [0, 0, 1, 0]],
  ['corrigir_cadastros', [0, 0, 1, 0]],
  ['configurar_regras', [0, 0, 1, 0]],
  ['visao_propria', [0, 0, 1, 0]],
  ['ranking_filiais', [0, 0, 1, 1]],
  ['antes_depois', [0, 0, 1, 1]],
  ['dados_prime', [0, 1, 1, 1]],
  ['filtrar_rede', [0, 0, 1, 1]],
  ['assistente', [0, 1, 1, 1]],
  ['usuarios_integracoes', [0, 0, 1, 0]],
  ['fechar_mes', [0, 0, 1, 0]],
  ['aprovar_mes', [0, 0, 0, 1]],
];

const COLUNAS: readonly Role[] = ['condutor', 'gestor_filial', 'gestao_frota', 'diretoria'];

const casos = ESPERADO.flatMap(([funcao, linha]) =>
  COLUNAS.map((papel, i) => ({ funcao, papel, pode: linha[i] === 1 })),
);

describe('matriz de acesso (#127)', () => {
  it('cobre toda função, sem sobrar nem faltar linha', () => {
    expect(ESPERADO.map(([f]) => f).sort()).toEqual(Object.keys(FUNCOES).sort());
    expect(COLUNAS).toEqual(ROLES);
  });

  it.each(casos)('$funcao · $papel → $pode', ({ funcao, papel, pode }) => {
    expect(podeFuncao([papel], funcao)).toBe(pode);
    const escopo = ESCOPO_DA_FUNCAO[funcao];
    if (escopo) expect(can({ roles: [papel] }, escopo)).toBe(pode);
  });

  it('CRLV: gestão baixa com documentos:ler; quem dirige só pelo link liberado', () => {
    for (const papel of ROLES) {
      expect(can({ roles: [papel] }, 'documentos:ler')).toBe(papel === 'gestao_frota');
    }
  });

  it('podeFuncao ignora papel legado, desconhecido e lista vazia', () => {
    expect(podeFuncao(['admin_ti'], 'usuarios_integracoes')).toBe(false);
    expect(podeFuncao(['financeiro'], 'aprovar_mes')).toBe(false);
    expect(podeFuncao(['root'], 'painel')).toBe(false);
    expect(podeFuncao([], 'painel')).toBe(false);
    expect(podeFuncao(null, 'painel')).toBe(false);
  });

  it('com mais de um nível, vale a união', () => {
    expect(podeFuncao(['condutor', 'gestor_filial'], 'checklist_semanal')).toBe(true);
    expect(podeFuncao(['condutor', 'gestor_filial'], 'tratar_chamados')).toBe(true);
  });

  it('MATRIZ só usa os 4 níveis', () => {
    for (const papeis of Object.values(MATRIZ)) {
      for (const p of papeis) expect(ROLES).toContain(p);
    }
  });
});
