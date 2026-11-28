import { describe, expect, it } from 'vitest';
import { lerAlteracaoUsuario, lerNovoUsuario } from './formulario';

function form(campos: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) {
    for (const item of Array.isArray(v) ? v : [v]) f.append(k, item);
  }
  return f;
}

describe('lerNovoUsuario', () => {
  const base = { username: 'ana_1', nome: ' Ana ', email: '', senha: 'senha-forte-1' };
  it('aceita e normaliza (nome sem espaços, e-mail vazio omitido)', () => {
    expect(lerNovoUsuario(form({ ...base, papeis: ['diretoria', 'financeiro'] }))).toEqual({
      ok: true,
      dados: {
        username: 'ana_1',
        nome: 'Ana',
        senha: 'senha-forte-1',
        papeis: ['diretoria', 'financeiro'],
      },
    });
  });
  it('inclui o e-mail quando informado', () => {
    const r = lerNovoUsuario(form({ ...base, email: 'a@x.com' }));
    expect(r).toMatchObject({ ok: true, dados: { email: 'a@x.com', papeis: [] } });
  });
  it('devolve um erro por campo, em pt-BR', () => {
    const r = lerNovoUsuario(
      form({ username: '1a', nome: '', email: 'x', senha: 'curta', papeis: 'root' }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.erros).sort()).toEqual(['email', 'nome', 'papeis', 'senha', 'username']);
      expect(r.erros.nome).toBe('Informe o nome');
      expect(r.erros.senha).toBe('A senha precisa de 8+ caracteres');
    }
  });
});

describe('lerAlteracaoUsuario', () => {
  it('senha em branco é omitida; e-mail vazio vira null; suspenso lê o checkbox', () => {
    expect(
      lerAlteracaoUsuario(form({ nome: 'Ana', email: '', senha: '', papeis: ['admin_ti'] })),
    ).toEqual({
      ok: true,
      dados: { nome: 'Ana', email: null, suspenso: false, papeis: ['admin_ti'] },
    });
    expect(lerAlteracaoUsuario(form({ nome: 'Ana', suspenso: 'on' }))).toMatchObject({
      ok: true,
      dados: { suspenso: true, papeis: [] },
    });
  });
  it('envia a nova senha quando preenchida', () => {
    expect(lerAlteracaoUsuario(form({ nome: 'Ana', senha: 'nova-senha-1' }))).toMatchObject({
      ok: true,
      dados: { senha: 'nova-senha-1' },
    });
  });
  it('rejeita senha curta e nome vazio', () => {
    const r = lerAlteracaoUsuario(form({ nome: '', senha: 'curta' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erros).sort()).toEqual(['nome', 'senha']);
  });
});
