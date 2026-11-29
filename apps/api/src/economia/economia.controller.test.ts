import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { EconomiaRepositorioFalso } from './__fixtures__/economia';
import { EconomiaModule } from './economia.module';
import { EconomiaRepositorio } from './economia.repositorio';

describe('EconomiaController (HTTP)', () => {
  let t: AppModulo;
  let repo: EconomiaRepositorioFalso;
  const get = (query: string, token = TOKEN_SERVICO) =>
    t.http().get(`/indicadores/economia?${query}`).set('Authorization', token);

  beforeAll(async () => {
    repo = new EconomiaRepositorioFalso();
    t = await criarAppModulo(EconomiaModule, [[EconomiaRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('responde em snake_case, só com agregados', async () => {
    const r = await get('de=2031-04&ate=2031-05');
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual([
      'ate',
      'cobertura',
      'de',
      'kpis',
      'mes_cidade',
      'por_cidade',
      'por_mes',
    ]);
    expect(r.body.kpis).toEqual({
      gasto: 975,
      economia_conservadora: 120,
      economia_maxima: 130,
      percentual_conservadora: 12.3,
      percentual_maxima: 13.3,
    });
    expect(r.body.cobertura).toEqual({ abastecimentos_com_referencia: 2, total: 3 });
    expect(r.body.por_mes[0]).toEqual({
      mes: '2031-04',
      empresa: 'Empresa Teste',
      gasto: 650,
      litros: 100,
      economia_conservadora: 120,
      economia_maxima: 130,
    });
    // período futuro: o último mês fechado é o próprio `ate`
    expect(r.body.mes_cidade).toBe('2031-05');
    expect(r.body.por_cidade).toEqual([
      {
        cidade: 'Cidade Sem Rede',
        combustivel: 'gasolina',
        litros_mes: 50,
        preco_medio_pago: 6.5,
        menor_preco_hoje: null,
        posto_mais_barato: null,
        economia_mes: null,
      },
    ]);
  });

  it('aceita a lista de empresas por vírgula ou repetida e filial_id', async () => {
    const a = '00000000-0000-4000-8000-00000000000a';
    const b = '00000000-0000-4000-8000-00000000000b';
    expect((await get(`de=2031-04&ate=2031-05&empresa=${a},${b}&filial_id=${a}`)).status).toBe(200);
    expect(repo.chamadas.at(-1)!.recorte).toMatchObject({ empresaIds: [a, b], filialIds: [a] });
    expect((await get(`de=2031-04&ate=2031-05&empresa=${a}&empresa=${b}`)).status).toBe(200);
    expect(repo.chamadas.at(-1)!.recorte.empresaIds).toEqual([a, b]);
  });

  it('400 em filtro inválido; 403 sem painel:ler', async () => {
    for (const q of [
      'ate=2031-05',
      'de=2031-06&ate=2031-05',
      'de=2029-01&ate=2031-01',
      'de=2031-13&ate=2031-13',
      'de=2031-01&ate=2031-02&empresa=xpto',
      'de=2031-01&ate=2031-02&setor=1',
    ]) {
      expect((await get(q)).status, q).toBe(400);
    }
    expect((await get('de=2031-01&ate=2031-02', 'Bearer jwt:sub-x:prestador')).status).toBe(403);
    expect((await get('de=2031-01&ate=2031-02', 'Bearer jwt:sub-y:gestao_frota')).status).toBe(200);
  });
});
