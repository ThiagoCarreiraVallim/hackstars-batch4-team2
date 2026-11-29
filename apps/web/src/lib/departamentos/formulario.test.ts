import { describe, expect, it } from 'vitest';
import {
  MSG_NOME,
  MSG_SEM_SETOR,
  lerNomeDepartamento,
  lerSetores,
  mensagemDescontinuar,
  validarSetores,
} from './formulario';

describe('formulário de departamentos', () => {
  it('nome: trim, espaços simples e 2 a 60 caracteres', () => {
    expect(lerNomeDepartamento('  Locação   de máquinas ')).toEqual({
      ok: true,
      nome: 'Locação de máquinas',
    });
    expect(lerNomeDepartamento('x')).toEqual({ ok: false, erro: MSG_NOME });
    expect(lerNomeDepartamento('a'.repeat(61))).toEqual({ ok: false, erro: MSG_NOME });
    expect(lerNomeDepartamento(null)).toEqual({ ok: false, erro: MSG_NOME });
  });

  it('setores marcados sem repetição; gestor de filial exige um', () => {
    const f = new FormData();
    f.append('departamentos', 'd1');
    f.append('departamentos', 'd1');
    f.append('departamentos', '');
    f.append('departamentos', 'd2');
    expect(lerSetores(f)).toEqual(['d1', 'd2']);
    expect(validarSetores(['gestor_filial'], [])).toBe(MSG_SEM_SETOR);
    expect(validarSetores(['gestor_filial'], ['d1'])).toBeNull();
    expect(validarSetores(['diretoria'], [])).toBeNull();
  });

  it('mensagem do diálogo de descontinuar', () => {
    expect(mensagemDescontinuar('Peças', 2, 3)).toBe(
      'O departamento "Peças" tem 2 pessoa(s) e 3 veículo(s). Descontinuar mesmo assim? ' +
        'Eles continuam no histórico, mas o departamento sai das listas e dos novos cadastros.',
    );
  });
});
