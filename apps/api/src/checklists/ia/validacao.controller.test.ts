// GET /checklists/:id/validacao (HTTP, sem banco). SIMULADO.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../../__fixtures__/modulo';
import { UsuariosRepositorio } from '../../auth/usuarios.repositorio';
import { UsuariosRepositorioFalso } from '../../__fixtures__/usuarios';
import { ArmazenamentoModule } from '../../armazenamento/armazenamento.module';
import { ChecklistsIaModule } from './checklists-ia.module';
import { ValidacaoFotosRepositorioFalso } from './__fixtures__/validacao-fotos-repositorio-falso';
import { ValidacaoFotosRepositorio } from './validacao-fotos.repositorio';
import { Module } from '@nestjs/common';

const CK = 'cc000000-0000-4000-8000-000000000001';
const CONDUTOR = 'c0000000-0000-4000-8000-000000000001';
const OUTRO = 'c0000000-0000-4000-8000-000000000002';

@Module({ imports: [ArmazenamentoModule, ChecklistsIaModule] })
class ModuloTeste {}

describe('ValidacaoController (HTTP)', () => {
  let t: AppModulo;
  const repo = new ValidacaoFotosRepositorioFalso();
  const usuarios = new UsuariosRepositorioFalso();

  beforeAll(async () => {
    repo.addChecklist({ id: CK, condutorId: CONDUTOR });
    repo.addFoto(CK, 'frente', { validacaoIa: 'aprovada', motivo: 'ok', tentativas: 1 });
    repo.addFoto(CK, 'traseira', {
      validacaoIa: 'recusada',
      motivo: 'A foto não mostra o veículo. Tire de novo mostrando a traseira.',
      tentativas: 1,
      validadoEm: new Date('2026-11-02T13:00:00Z'),
      detalhe: {
        motivos: [
          {
            codigo: 'sem_veiculo',
            mensagem: 'A foto não mostra o veículo. Tire de novo mostrando a traseira.',
          },
        ],
        rotulos: [],
        qualidade: { brilho: 70, nitidez: 60, contraste: 50 },
        placa_lida: null,
        km_lido: null,
        km_anterior: null,
        sha256: 'a'.repeat(64),
        provedor: 'rekognition',
      },
    });
    for (const [sub, condutorId] of [
      ['sub-condutor', CONDUTOR],
      ['sub-outro', OUTRO],
    ] as const) {
      await usuarios.salvarDoLogto({ logtoId: sub, papel: 'condutor', condutorId });
    }
    t = await criarAppModulo(ModuloTeste, [
      [ValidacaoFotosRepositorio, repo],
      [UsuariosRepositorio, usuarios],
    ]);
  });
  afterAll(() => t.fechar());

  const get = (token: string, id = CK) =>
    t.http().get(`/checklists/${id}/validacao`).set('Authorization', token);

  it('serviço: situação agregada em snake_case, com fotos_refazer e danos_sugeridos vazio', async () => {
    const r = await get(TOKEN_SERVICO).expect(200);
    expect(r.body).toMatchObject({
      checklist_id: CK,
      situacao: 'reprovada',
      pendente_de_foto: true,
      fotos_refazer: ['traseira'],
      danos_sugeridos: [],
    });
    expect(r.body.fotos[1]).toEqual({
      foto_id: expect.any(String),
      posicao: 'traseira',
      situacao: 'reprovada',
      motivos: [
        {
          codigo: 'sem_veiculo',
          mensagem: 'A foto não mostra o veículo. Tire de novo mostrando a traseira.',
        },
      ],
      km_lido: null,
      placa_lida: null,
      validado_em: '2026-11-02T13:00:00.000Z',
      tentativas: 1,
    });
    expect(r.body.fotos[0]).toMatchObject({ situacao: 'ok', motivos: [] });
  });

  it('checklists:ler e o próprio condutor: 200; outro condutor: 403; inexistente: 404', async () => {
    await get('Bearer jwt:sub-gestao:gestao_frota').expect(200); // papel com checklists:ler
    await get('Bearer jwt:sub-condutor:condutor').expect(200);
    await get('Bearer jwt:sub-outro:condutor').expect(403);
    await get(TOKEN_SERVICO, '00000000-0000-4000-8000-000000000999').expect(404);
    await get(TOKEN_SERVICO, 'nao-e-uuid').expect(400);
  });
});
