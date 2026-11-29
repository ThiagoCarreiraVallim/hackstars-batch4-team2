import { describe, expect, it } from 'vitest';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from '../auth/usuario-atual';
import {
  acoesPermitidas,
  cuidaDoSetor,
  perfil,
  podeCancelar,
  podePedir,
  podeVer,
  responsavelDevolucao,
  responsavelSaida,
  veTudo,
  type EmprestimoParaPermissao,
} from './permissoes';

const F1 = 'f1';
const F2 = 'f2';
const COMERCIAL = 'comercial';
const SERVICOS = 'servicos';

const sessao = (papeis: string[], extra: Partial<Autenticado> = {}): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  usuarioId: 'u-1',
  logtoId: 'sub-1',
  papeis,
  filialId: F1,
  departamentoIds: [],
  ...extra,
});

const EMP: EmprestimoParaPermissao = {
  situacao: 'solicitado',
  filialId: F1,
  departamentoOrigemId: COMERCIAL,
  filialDestinoId: F1,
  departamentoDestinoId: SERVICOS,
  solicitadoPor: 'u-marta',
};

const marta = sessao(['gestor_filial'], { usuarioId: 'u-marta', departamentoIds: [SERVICOS] });
const paulo = sessao(['gestor_filial'], { usuarioId: 'u-paulo', departamentoIds: [COMERCIAL] });
const frota = sessao(['gestao_frota'], { usuarioId: 'u-ana' });
const diretoria = sessao(['diretoria']);
const condutor = sessao(['condutor']);

describe('perfil e leitura', () => {
  it('papéis da sessão; desenvolvimento age como todos', () => {
    expect(perfil(frota)).toMatchObject({ frota: true, gestor: false, dev: false });
    expect(perfil(DESENVOLVIMENTO)).toMatchObject({ dev: true, frota: true, gestor: true });
    expect(perfil(SERVICO)).toMatchObject({ servico: true, frota: false });
    expect(veTudo(perfil(frota))).toBe(true);
    // #127: a diretoria não entra em empréstimos
    expect(veTudo(perfil(diretoria))).toBe(false);
    expect(veTudo(perfil(marta))).toBe(false);
  });

  it('gestor cuida dos setores dele; sem setores, da filial inteira', () => {
    expect(cuidaDoSetor(marta, { filialId: F1, departamentoId: SERVICOS })).toBe(true);
    expect(cuidaDoSetor(marta, { filialId: F1, departamentoId: COMERCIAL })).toBe(false);
    expect(cuidaDoSetor(marta, { filialId: F2, departamentoId: SERVICOS })).toBe(false);
    const semSetor = sessao(['gestor_filial']);
    expect(cuidaDoSetor(semSetor, { filialId: F1, departamentoId: COMERCIAL })).toBe(true);
    expect(
      cuidaDoSetor(sessao(['gestor_filial'], { filialId: null }), {
        filialId: F1,
        departamentoId: COMERCIAL,
      }),
    ).toBe(false);
    expect(cuidaDoSetor(frota, { filialId: F1, departamentoId: COMERCIAL })).toBe(false);
    expect(cuidaDoSetor(DESENVOLVIMENTO, { filialId: F2, departamentoId: COMERCIAL })).toBe(true);
  });

  it('vê o empréstimo quem é da origem, do destino, quem pediu ou quem vê tudo', () => {
    expect(podeVer(marta, EMP)).toBe(true);
    expect(podeVer(paulo, EMP)).toBe(true);
    expect(podeVer(frota, EMP)).toBe(true);
    expect(podeVer(diretoria, EMP)).toBe(false);
    expect(podeVer(sessao(['gestor_filial'], { departamentoIds: ['pecas'] }), EMP)).toBe(false);
    expect(podeVer(condutor, { ...EMP, solicitadoPor: 'outro' })).toBe(false);
  });
});

describe('pedir (#127)', () => {
  it.each([
    ['condutor', condutor, false],
    ['gestor de departamento', marta, true],
    ['gestor de frota', frota, true],
    ['diretoria', diretoria, false],
  ])('%s pede? %s', (_quem, u, pode) => {
    expect(podePedir(perfil(u))).toBe(pode);
  });
});

describe('responsáveis', () => {
  it('saída: gestor do setor dono; sem gestor, o Gestor de Frota', () => {
    expect(responsavelSaida(paulo, EMP, true)).toBe(true);
    expect(responsavelSaida(marta, EMP, true)).toBe(false);
    expect(responsavelSaida(frota, EMP, true)).toBe(false);
    expect(responsavelSaida(frota, EMP, false)).toBe(true);
  });

  it('devolução: gestor do destino ou quem pediu', () => {
    expect(responsavelDevolucao(marta, EMP)).toBe(true);
    expect(responsavelDevolucao(paulo, EMP)).toBe(false);
    expect(responsavelDevolucao(sessao(['condutor'], { usuarioId: 'u-marta' }), EMP)).toBe(true);
  });

  it('cancela quem pediu ou o Gestor de Frota', () => {
    expect(podeCancelar(marta, EMP)).toBe(true);
    expect(podeCancelar(frota, EMP)).toBe(true);
    expect(podeCancelar(paulo, EMP)).toBe(false);
  });
});

describe('acoesPermitidas', () => {
  it('por situação e por papel', () => {
    expect(acoesPermitidas(frota, EMP, true)).toEqual(['autorizar', 'recusar', 'cancelar']);
    expect(acoesPermitidas(marta, EMP, true)).toEqual(['cancelar']);
    expect(acoesPermitidas(paulo, EMP, true)).toEqual([]);
    const pendente = { ...EMP, situacao: 'saida_pendente' as const };
    expect(acoesPermitidas(paulo, pendente, true)).toEqual(['designar_saida']);
    expect(acoesPermitidas(frota, pendente, false)).toEqual(['designar_saida', 'cancelar']);
    const emprestado = { ...EMP, situacao: 'emprestado' as const };
    expect(acoesPermitidas(marta, emprestado, true)).toEqual(['pedir_devolucao']);
    expect(acoesPermitidas(frota, { ...EMP, situacao: 'devolvido' }, true)).toEqual([]);
  });
});
