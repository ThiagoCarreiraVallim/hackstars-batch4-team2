import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';
import {
  CotasRepositorioFalso,
  PESSOA_COM_COTA,
  PESSOA_INEXISTENTE,
  PESSOA_SEM_COTA,
} from './__fixtures__/cotas';
import { CotasModule } from './cotas.module';
import { CotasRepositorio } from './cotas.repositorio';

describe('CotasController (HTTP)', () => {
  let t: AppModulo;
  const rota = (id = PESSOA_COM_COTA) => `/pessoas/${id}/cota-combustivel`;
  const EDITOR = 'Bearer jwt:sub-gestor:gestao_frota';
  const LEITOR = 'Bearer jwt:sub-leitor:gestor_filial';
  // login de condutor ligado à pessoa PESSOA_COM_COTA (usuarios.condutor_id)
  const CONDUTOR = 'Bearer jwt:sub-condutor:condutor';

  beforeAll(async () => {
    const usuarios = new UsuariosRepositorioFalso();
    await usuarios.salvarDoLogto({ logtoId: 'sub-condutor', condutorId: PESSOA_COM_COTA });
    t = await criarAppModulo(CotasModule, [
      [CotasRepositorio, new CotasRepositorioFalso()],
      [UsuariosRepositorio, usuarios],
    ]);
  });
  afterAll(() => t.fechar());

  it('GET em snake_case, sem dado pessoal', async () => {
    const r = await t.http().get(`${rota()}?mes=2026-11`).set('Authorization', TOKEN_SERVICO);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      pessoa_id: PESSOA_COM_COTA,
      mes: '2026-11',
      cota_litros_mes: 120,
      consumido_litros: 85.4,
      restante_litros: 34.6,
      percentual_usado: 71.2,
      situacao: 'ok',
      abastecimentos: 2,
    });
  });

  it('GET: 404, mês e id inválidos, sem escopo', async () => {
    const get = (url: string, token = TOKEN_SERVICO) =>
      t.http().get(url).set('Authorization', token);
    const nf = await get(rota(PESSOA_INEXISTENTE));
    expect(nf.status).toBe(404);
    expect(nf.body.mensagem ?? nf.body.message).toBe('Pessoa não encontrada.');
    expect((await get(`${rota()}?mes=2026-13`)).status).toBe(400);
    expect((await get('/pessoas/xyz/cota-combustivel')).status).toBe(400);
    expect((await get(rota(), 'Bearer jwt:sub-x:prestador')).status).toBe(403);
    expect((await get(rota(), 'Bearer jwt:sub-y:financeiro')).status).toBe(200);
    expect((await get(`${rota()}?mes=2026-11`, LEITOR)).status).toBe(200);
  });

  it('GET: condutor lê só a própria cota', async () => {
    const get = (id: string) => t.http().get(rota(id)).set('Authorization', CONDUTOR);
    expect((await get(PESSOA_COM_COTA)).status).toBe(200);
    const outro = await get(PESSOA_SEM_COTA);
    expect(outro.status).toBe(403);
    expect(JSON.stringify(outro.body)).toContain('sua própria cota');
  });

  it('PATCH exige veiculos:editar e valida o corpo', async () => {
    const patch = (corpo: object, token = EDITOR) =>
      t.http().patch(rota()).set('Authorization', token).send(corpo);
    expect((await patch({ cota_litros_mes: 100 }, TOKEN_SERVICO)).status).toBe(403);
    expect((await patch({ cota_litros_mes: 100 }, LEITOR)).status).toBe(403);
    for (const invalido of [0, -5, 5001, '100']) {
      expect((await patch({ cota_litros_mes: invalido })).status).toBe(400);
    }
    const ok = await patch({ cota_litros_mes: 150 });
    expect(ok.status).toBe(200);
    expect(ok.body.cota_litros_mes).toBe(150);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'condutor.cota_alterada',
        atorId: 'sub-gestor',
        dados: { antes: 120, depois: 150 },
      }),
    );
    expect((await patch({ cota_litros_mes: null })).body.situacao).toBe('sem_cota');
  });
});
