// POST /checklists/fotos/pre-validacao (HTTP, sem banco e sem AWS). Fotos sintéticas.
import { Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configTeste } from '../../__fixtures__/config';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../../__fixtures__/modulo';
import { ArmazenamentoModule } from '../../armazenamento/armazenamento.module';
import { ChecklistsIaModule } from './checklists-ia.module';
import {
  ClienteVisaoFalso,
  analiseVazia,
  analiseVeiculo,
} from './__fixtures__/cliente-visao-falso';
import { PreValidacaoRepositorioFalso } from './__fixtures__/pre-validacao-repositorio-falso';
import { ValidacaoFotosRepositorioFalso } from './__fixtures__/validacao-fotos-repositorio-falso';
import { LIMITE_POR_MINUTO } from './pre-validacao';
import { PreValidacaoService } from './pre-validacao.service';

const EXIGIDA = '7f000000-0000-4000-8000-000000000001';
const VEICULO = 'c1000000-0000-4000-8000-000000000001';
const CONDUTOR = 'Bearer jwt:sub-condutor:condutor';

@Module({ imports: [ArmazenamentoModule, ChecklistsIaModule] })
class ModuloTeste {}

describe('PreValidacaoController (HTTP)', () => {
  let t: AppModulo;
  const visao = new ClienteVisaoFalso()
    .programar('frente-ok', analiseVeiculo('ABC1D23'))
    .programar('chao', analiseVazia());
  const repo = new PreValidacaoRepositorioFalso();
  repo.fotosExigidas.set(EXIGIDA, 'frente');
  repo.veiculos.set(VEICULO, { placa: 'ABC1D23', kmAnterior: 10_000, repetida: false });
  const servico = new PreValidacaoService(
    repo,
    new ValidacaoFotosRepositorioFalso(),
    visao,
    configTeste({ VALIDACAO_IA_ATIVA: '1' }),
  );

  beforeAll(async () => {
    t = await criarAppModulo(ModuloTeste, [[PreValidacaoService, servico]]);
  });
  afterAll(() => t.fechar());

  const enviar = (texto: string, campos: Record<string, string>, token = CONDUTOR) => {
    let req = t
      .http()
      .post('/checklists/fotos/pre-validacao')
      .set('Authorization', token)
      .attach('arquivo', Buffer.from(texto), { filename: 'foto.jpg', contentType: 'image/jpeg' });
    for (const [k, v] of Object.entries(campos)) req = req.field(k, v);
    return req;
  };

  it('aprovada (200, snake_case) com validacao_token', async () => {
    const r = await enviar('frente-ok', { foto_exigida_id: EXIGIDA, veiculo_id: VEICULO }).expect(
      200,
    );
    expect(r.body).toMatchObject({
      situacao: 'aprovada',
      motivo: null,
      dicas: [],
      validacao_token: expect.any(String),
    });
  });

  it('reprovada com motivo e dicas', async () => {
    const r = await enviar('chao', { posicao: 'traseira' }).expect(200);
    expect(r.body).toMatchObject({
      situacao: 'reprovada',
      motivo: 'O veículo não apareceu na foto.',
      dicas: ['Enquadre a traseira inteira, com a placa.'],
    });
  });

  it('400 sem posição; 403 sem checklists:criar (token de serviço)', async () => {
    await enviar('chao', {}).expect(400);
    await enviar('chao', { posicao: 'frente' }, TOKEN_SERVICO).expect(403);
  });

  it(`429 com mensagem em pt-BR depois de ${LIMITE_POR_MINUTO} por minuto`, async () => {
    const token = 'Bearer jwt:sub-apressado:condutor';
    for (let i = 0; i < LIMITE_POR_MINUTO; i++) {
      await enviar('chao', { posicao: 'frente' }, token).expect(200);
    }
    const r = await enviar('chao', { posicao: 'frente' }, token).expect(429);
    expect(r.body.message).toMatch(/Espere um minuto/);
  });
});
