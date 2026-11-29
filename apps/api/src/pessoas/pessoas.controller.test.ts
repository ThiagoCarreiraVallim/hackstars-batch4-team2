import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { THIAGO } from '../__fixtures__/cenario';
import { PessoasRepositorioFalso, TELEFONE_EXTRA_THIAGO } from '../__fixtures__/pessoas';
import { PessoasRepositorio } from './pessoas.repositorio';

describe('PessoasController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({ provedores: [[PessoasRepositorio, new PessoasRepositorioFalso()]] });
  });
  afterAll(() => t.app.close());

  it('GET /pessoas?telefone= em snake_case, mascarado (contrato do agente)', async () => {
    await http().get('/pessoas?telefone=5566999990004').expect(401);
    const r = await http()
      .get('/pessoas?telefone=5566999990004')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body).toMatchObject({
      nome: 'Thiago Vallim',
      telefone: '5566999990004',
      filial_id: expect.any(String),
      cpf: '***.995.350-**',
      cnh: '*******9900',
      cnh_validade: '2030-08-15',
      cadastro_bloqueado: false,
    });
  });

  it('acha pelo segundo telefone; 404 desconhecido; 400 inválido', async () => {
    const r = await http()
      .get(`/pessoas?telefone=${encodeURIComponent(TELEFONE_EXTRA_THIAGO)}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body.id).toBe(THIAGO.id);
    await http()
      .get('/pessoas?telefone=5500000000000')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
    const invalido = await http()
      .get('/pessoas?telefone=12')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    expect(invalido.body.erros[0].campo).toBe('telefone');
  });

  it('GET /pessoas/:id: ficha mascarada; revelar só com escopo; C4 e permissão', async () => {
    const frota = tokenPessoa('sub-frota', 'gestao_frota');
    const r = await http().get(`/pessoas/${THIAGO.id}`).set('Authorization', frota).expect(200);
    expect(r.body).toMatchObject({
      nome: 'Thiago Vallim',
      cpf: '***.995.350-**',
      cnh: '*******9900',
      cnh_validade: '2030-08-15',
      alerta_cnh: { situacao: 'em_dia' },
      dados_visiveis: false,
      posse_atual: null,
    });
    expect(r.body.telefones[0]).toMatchObject({ numero: '(66) •••••-0004', principal: true });

    const aberto = await http()
      .get(`/pessoas/${THIAGO.id}?revelar=true`)
      .set('Authorization', frota)
      .expect(200);
    expect(aberto.body).toMatchObject({ cpf: THIAGO.cpf, dados_visiveis: true });
    expect(aberto.body.telefones[0].numero).toBe('(66) 99999-0004');

    // sem filial no cadastro, o gestor de filial não vê ninguém (C4): 404, sem revelar
    await http()
      .get(`/pessoas/${THIAGO.id}`)
      .set('Authorization', tokenPessoa('sub-sem-filial', 'gestor_filial'))
      .expect(404);
    await http().get(`/pessoas/${THIAGO.id}`).set('Authorization', TOKEN_SERVICO).expect(403);
    await http()
      .get('/pessoas/00000000-0000-4000-8000-000000000999')
      .set('Authorization', frota)
      .expect(404);
  });

  it('GET /pessoas/:id/telefones: agente inteiro; sessão mascarada, C4 e revelar', async () => {
    const url = `/pessoas/${THIAGO.id}/telefones`;
    const agente = await http().get(url).set('Authorization', TOKEN_SERVICO).expect(200);
    expect(agente.body[0].telefone).toBe('+5566999990004');

    const frota = tokenPessoa('sub-frota-tel', 'gestao_frota');
    const mascarado = await http().get(url).set('Authorization', frota).expect(200);
    expect(mascarado.body[0]).toMatchObject({ telefone: '(66) •••••-0004', principal: true });

    t.auditoria.registrar.mockClear();
    const aberto = await http().get(`${url}?revelar=true`).set('Authorization', frota).expect(200);
    expect(aberto.body[0].telefone).toBe('+5566999990004');
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'pessoa.dados_pessoais_lidos', entidadeId: THIAGO.id }),
    );

    // gestor de filial sem filial no cadastro: fora da área (C4)
    await http()
      .get(url)
      .set('Authorization', tokenPessoa('sub-sem-filial-tel', 'gestor_filial'))
      .expect(404);
  });

  it('gestão dos telefones: lista, adiciona, duplicado 409, principal, remove', async () => {
    const gestor = tokenPessoa('sub-ana', 'gestor_filial');
    const lista = await http()
      .get(`/pessoas/${THIAGO.id}/telefones`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(lista.body).toHaveLength(2);
    expect(lista.body[0]).toMatchObject({ principal: true, pessoa_id: THIAGO.id });

    const novo = await http()
      .post(`/pessoas/${THIAGO.id}/telefones`)
      .set('Authorization', gestor)
      .send({ telefone: '+55 66 97777-6666' })
      .expect(201);
    expect(novo.body).toMatchObject({ telefone: '+5566977776666', principal: false });
    await http()
      .post(`/pessoas/${THIAGO.id}/telefones`)
      .set('Authorization', gestor)
      .send({ telefone: '5566977776666' })
      .expect(409);

    const principal = await http()
      .patch(`/pessoas/${THIAGO.id}/telefones/${novo.body.id}`)
      .set('Authorization', gestor)
      .send({ principal: true })
      .expect(200);
    expect(principal.body.principal).toBe(true);
    await http()
      .patch(`/pessoas/${THIAGO.id}/telefones/${novo.body.id}`)
      .set('Authorization', gestor)
      .send({ principal: false })
      .expect(400);
    await http()
      .delete(`/pessoas/${THIAGO.id}/telefones/${novo.body.id}`)
      .set('Authorization', gestor)
      .expect(409);
    const antigo = lista.body[0].id;
    await http()
      .delete(`/pessoas/${THIAGO.id}/telefones/${antigo}`)
      .set('Authorization', gestor)
      .expect(204);
  });
});
