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
    expect(lerNovoUsuario(form({ ...base, papeis: ['diretoria', 'gestao_frota'] }))).toEqual({
      ok: true,
      dados: {
        username: 'ana_1',
        nome: 'Ana',
        senha: 'senha-forte-1',
        papeis: ['diretoria', 'gestao_frota'],
      },
      setores: null,
    });
  });
  it('gestor de filial exige setor (C4) e devolve os setores marcados', () => {
    const semSetor = lerNovoUsuario(form({ ...base, papeis: ['gestor_filial'] }));
    expect(semSetor).toEqual({
      ok: false,
      erros: { departamentos: 'Escolha pelo menos um setor.' },
    });
    const comSetor = lerNovoUsuario(
      form({ ...base, papeis: ['gestor_filial'], departamentos: ['d1', 'd2'] }),
    );
    expect(comSetor).toMatchObject({ ok: true, setores: ['d1', 'd2'] });
    const edicao = lerAlteracaoUsuario(
      form({ nome: 'Ana', email: '', senha: '', papeis: 'gestor_filial' }),
    );
    expect(edicao).toMatchObject({ ok: false, erros: { departamentos: expect.any(String) } });
    const curta = lerNovoUsuario(form({ ...base, senha: 'x', papeis: ['gestor_filial'] }));
    expect(curta.ok || Object.keys(curta.erros).sort()).toEqual(['departamentos', 'senha']);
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

describe('WhatsApp do agente', () => {
  const base = { username: 'ana_1', nome: 'Ana', email: '', senha: 'senha-forte-1' };
  it('criar: normaliza para E.164; vazio fica de fora; inválido dá erro', () => {
    expect(lerNovoUsuario(form({ ...base, telefone: '(66) 99999-0001' }))).toMatchObject({
      ok: true,
      dados: { telefone: '+5566999990001' },
    });
    const vazio = lerNovoUsuario(form({ ...base, telefone: '' }));
    expect(vazio.ok && 'telefone' in vazio.dados).toBe(false);
    expect(lerNovoUsuario(form({ ...base, telefone: '123' }))).toEqual({
      ok: false,
      erros: { telefone: 'WhatsApp inválido: use DDD + número' },
    });
  });
  it('editar: vazio mantém, número troca e a caixa remover apaga', () => {
    const edicao = { nome: 'Ana', email: '', senha: '', papeis: ['gestao_frota'] };
    const mantem = lerAlteracaoUsuario(form({ ...edicao, telefone: '' }));
    expect(mantem.ok && 'telefone' in mantem.dados).toBe(false);
    expect(lerAlteracaoUsuario(form({ ...edicao, telefone: '66999990001' }))).toMatchObject({
      ok: true,
      dados: { telefone: '+5566999990001' },
    });
    expect(
      lerAlteracaoUsuario(form({ ...edicao, telefone: '', remover_telefone: 'on' })),
    ).toMatchObject({ ok: true, dados: { telefone: null } });
  });
});

describe('lerAlteracaoUsuario', () => {
  it('senha em branco é omitida; e-mail vazio vira null; suspenso lê o checkbox', () => {
    expect(
      lerAlteracaoUsuario(form({ nome: 'Ana', email: '', senha: '', papeis: ['gestao_frota'] })),
    ).toEqual({
      ok: true,
      dados: { nome: 'Ana', email: null, suspenso: false, papeis: ['gestao_frota'] },
      setores: null,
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
