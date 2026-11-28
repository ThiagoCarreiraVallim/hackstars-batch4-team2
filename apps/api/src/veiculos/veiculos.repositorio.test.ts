// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { VeiculosRepositorioDrizzle } from './veiculos.repositorio';
import { filtrosVeiculosSchema } from './veiculos.schema';

describeComBanco('VeiculosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new VeiculosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('acha o Polo do seed com tanque, contrato e cartão', async () => {
    const polo = await repo.porPlaca('RQP3E45');
    expect(polo).toMatchObject({
      modelo: 'Polo',
      capacidadeTanqueL: 52,
      contrato: 'localiza',
      cartao: { final: '5093', status: 'liberado' },
    });
  });

  it('filtra por filial, situação, contrato e busca', async () => {
    const polo = (await repo.porPlaca('RQP3E45'))!;
    const daFilial = await repo.listar(filtrosVeiculosSchema.parse({ filialId: polo.filialId }));
    expect(daFilial.every((v) => v.filialId === polo.filialId)).toBe(true);
    const localiza = await repo.listar(filtrosVeiculosSchema.parse({ contrato: 'localiza' }));
    expect(localiza.length).toBeGreaterThan(0);
    expect(localiza.every((v) => v.contrato === 'localiza')).toBe(true);
    const busca = await repo.listar(filtrosVeiculosSchema.parse({ busca: 'rqp-3e' }));
    expect(busca.map((v) => v.placa)).toContain('RQP3E45');
  });

  it('usa o tanque do modelo quando o veículo não tem', async () => {
    const [strada] = await repo.listar(
      filtrosVeiculosSchema.parse({ busca: 'Strada', limite: 50 }),
    );
    expect(strada?.capacidadeTanqueL).toBe(58);
  });

  it('cria com contrato e atualiza', async () => {
    const polo = (await repo.porPlaca('RQP3E45'))!;
    const letra = () => String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const digitos = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    const agora = new Date();
    const novo = await repo.criar(
      {
        placa: `TS${letra()}${digitos[0]}${letra()}${digitos.slice(1)}`,
        marca: 'Fiat',
        modelo: 'Uno',
        ano: 2021,
        filialId: polo.filialId,
        departamentoId: polo.departamentoId,
        situacao: 'ativo',
        kmAtual: 10,
        uso: 'individual',
        exigirDocumentacao: false,
        contrato: 'proprio',
      },
      agora,
    );
    expect(novo).toMatchObject({ contrato: 'proprio', capacidadeTanqueL: 48, cartao: null });
    const alterado = await repo.atualizar(novo.id, { kmAtual: 20, cartaoFinal: '1234' }, agora);
    expect(alterado).toMatchObject({ kmAtual: 20, cartao: { final: '1234' } });
    expect(
      await repo.atualizar('00000000-0000-4000-8000-000000000000', { kmAtual: 1 }, agora),
    ).toBeNull();
  });
});
