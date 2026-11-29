import { Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FILIAL_A } from '../__fixtures__/acessos';
import {
  CadastroRepositorioFalso,
  pessoaCadastro,
  veiculoCadastro,
} from '../__fixtures__/cadastro';
import { criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { AcessosService } from '../acessos/acessos.service';
import { Armazenamento } from '../armazenamento/armazenamento';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { CadastroModule } from './cadastro.module';
import { CadastroRepositorio } from './cadastro.repositorio';

@Module({ imports: [ArmazenamentoModule, CadastroModule] })
class ModuloTeste {}

const JOAO = 'c0000000-0000-4000-8000-000000000001';
const VEICULO = 'd0000000-0000-4000-8000-000000000001';
const FROTA = 'Bearer jwt:sub-ana:gestao_frota';
const CONDUTOR = 'Bearer jwt:sub-joao:condutor';
const GESTOR = 'Bearer jwt:sub-carla:gestor_filial';

describe('CadastroController (HTTP)', () => {
  let t: AppModulo;
  const repo = new CadastroRepositorioFalso();
  const acessos = {
    criarAcesso: vi.fn().mockResolvedValue({
      senhaTemporaria: '123456',
      logtoId: 'logto-1',
      telefones: ['(65) •••••-0002'],
    }),
    trocarPapel: vi.fn().mockResolvedValue(false),
  };
  const armazenamento = { ler: vi.fn().mockResolvedValue(Buffer.from('%PDF-1.4')) };

  beforeAll(async () => {
    repo.pessoas.push(pessoaCadastro({ id: JOAO, nome: 'João Simulado' }));
    repo.veiculos.push(veiculoCadastro({ id: VEICULO, placa: 'ABC1D23' }));
    repo.crlvs.set(VEICULO, { url: 'docs/crlv.pdf', mimetype: 'application/pdf' });
    t = await criarAppModulo(ModuloTeste, [
      [CadastroRepositorio, repo],
      [AcessosService, acessos],
      [Armazenamento, armazenamento],
    ]);
  });
  afterAll(() => t.fechar());

  it('POST /cadastro/pessoas: 201 com a senha, no-store e erros em pt-BR', async () => {
    const corpo = {
      nome: 'Rita Simulada',
      papel: 'condutor',
      filial_id: FILIAL_A,
      celulares: '65 98888-0002',
      cnh_validade: '03/2028',
    };
    const r = await t.http().post('/cadastro/pessoas').set('authorization', FROTA).send(corpo);
    expect(r.status).toBe(201);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toMatchObject({ nome: 'Rita Simulada', senha_temporaria: '123456' });

    const ruim = await t
      .http()
      .post('/cadastro/pessoas')
      .set('authorization', FROTA)
      .send({ ...corpo, celulares: '9999-0001', cnh_validade: '2028' });
    expect(ruim.status).toBe(400);
    expect(ruim.body.erros.map((e: { mensagem: string }) => e.mensagem)).toEqual([
      'Celular inválido: 9999-0001. Use DDD + número.',
      'Validade da CNH no formato mm/aaaa.',
    ]);

    const semSetor = await t
      .http()
      .post('/cadastro/pessoas')
      .set('authorization', FROTA)
      .send({ ...corpo, celulares: '65 97777-0003', papel: 'gestor_filial' });
    expect(semSetor.status).toBe(400);
    expect(semSetor.body.erros[0].mensagem).toBe('Marque pelo menos um setor para o gestor.');

    const repetido = await t
      .http()
      .post('/cadastro/pessoas')
      .set('authorization', FROTA)
      .send(corpo);
    expect(repetido.status).toBe(409);

    const condutor = await t
      .http()
      .post('/cadastro/pessoas')
      .set('authorization', CONDUTOR)
      .send(corpo);
    expect(condutor.status).toBe(403);
  });

  it('GET e PATCH de pessoas exigem veiculos:editar', async () => {
    const gestor = await t.http().get('/cadastro/pessoas').set('authorization', GESTOR);
    expect(gestor.status).toBe(403);
    const r = await t
      .http()
      .get('/cadastro/pessoas?pendencia=sem_celular')
      .set('authorization', FROTA);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ pagina: 1, por_pagina: 25, pendencias: { sem_celular: 0 } });

    const patch = await t
      .http()
      .patch(`/cadastro/pessoas/${JOAO}`)
      .set('authorization', FROTA)
      .send({ cargo: 'Mecânico' });
    expect(patch.status).toBe(200);
    expect(patch.body).toMatchObject({ cargo: 'Mecânico', nivel: 'Operação' });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'cadastro.corrigido', entidadeId: JOAO }),
    );
    const vazio = await t
      .http()
      .patch(`/cadastro/pessoas/${JOAO}`)
      .set('authorization', FROTA)
      .send({});
    expect(vazio.status).toBe(400);
  });

  it('veículos: cadastro com placa normalizada e correção com placa inválida', async () => {
    const r = await t.http().post('/cadastro/veiculos').set('authorization', FROTA).send({
      placa: 'xyz-9a87',
      marca: 'Fiat',
      modelo: 'Mobi',
      combustivel: 'flex',
      capacidade_tanque_l: 47,
      filial_id: FILIAL_A,
      crlv_disponivel: true,
      crlv_validade: '12/2027',
    });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ placa: 'XYZ9A87', crlv_validade: '12/2027' });

    const ruim = await t
      .http()
      .patch(`/cadastro/veiculos/${VEICULO}`)
      .set('authorization', FROTA)
      .send({ placa: 'AB12' });
    expect(ruim.body.erros[0].mensagem).toBe('Placa inválida. Use ABC-1D23 ou ABC-1234.');

    const lista = await t.http().get('/cadastro/veiculos').set('authorization', FROTA);
    expect(lista.body.total).toBe(2);
  });

  it('GET /cadastro/resumo e /cadastro/registro', async () => {
    const resumo = await t.http().get('/cadastro/resumo').set('authorization', FROTA);
    expect(resumo.body).toMatchObject({ condutores_total: 0, ativos_sem_celular_pct: 0 });
    expect((await t.http().get('/cadastro/resumo').set('authorization', CONDUTOR)).status).toBe(
      403,
    );
    const registro = await t.http().get('/cadastro/registro?limite=8').set('authorization', FROTA);
    expect(registro.status).toBe(200);
    expect(registro.body).toEqual([]);
  });

  it('GET /veiculos/:id/crlv/arquivo baixa o PDF como anexo', async () => {
    const r = await t.http().get(`/veiculos/${VEICULO}/crlv/arquivo`).set('authorization', FROTA);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('application/pdf');
    expect(r.headers['content-disposition']).toBe('attachment; filename="CRLV-ABC1D23.pdf"');
  });
});
