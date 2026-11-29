import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { MODELO_C1 } from '../__fixtures__/cenario';
import {
  ChecklistModelosRepositorioDrizzle,
  montarModeloVigente,
} from './checklist-modelos.repositorio';

describe('montarModeloVigente', () => {
  it('sim_nao vira pergunta com a regra abrir_chamado; ok_nok vira item; fotos na ordem', () => {
    const m = montarModeloVigente(
      {
        id: 'm1',
        versao: 2,
        nome: 'C1',
        regras: [
          {
            se: { item: 'pneus_bom_estado', resposta: 'nao' },
            entao: 'abrir_chamado',
            alvo: 'Pneu',
          },
          {
            se: { item: 'km', resposta: 'divergente' },
            entao: 'pedir_foto',
            alvo: 'painel_hodometro',
          },
        ],
      },
      [
        {
          id: 'f2',
          posicao: 'traseira',
          rotulo: 'Traseira',
          instrucao: 'x',
          obrigatoria: true,
          ordem: 2,
        },
        {
          id: 'f1',
          posicao: 'frente',
          rotulo: 'Frente',
          instrucao: 'y',
          obrigatoria: true,
          ordem: 1,
        },
      ],
      [
        { codigo: 'pneus_bom_estado', rotulo: 'Pneus em bom estado?', tipo: 'sim_nao', bloco: 'P' },
        { codigo: 'sem_regra', rotulo: 'Outra?', tipo: 'sim_nao', bloco: 'P' },
        { codigo: 'farol', rotulo: 'Farol', tipo: 'ok_nok', bloco: 'Luzes' },
        { codigo: 'outros', rotulo: 'Outros', tipo: 'texto', bloco: 'Outros' },
      ],
    );
    expect(m.fotos.map((f) => [f.id, f.posicao])).toEqual([
      ['f1', 'frente'],
      ['f2', 'traseira'],
    ]);
    expect(m.perguntas).toEqual([
      {
        codigo: 'pneus_bom_estado',
        rotulo: 'Pneus em bom estado?',
        problemaQuando: 'nao',
        abreChamado: true,
        categoriaChamado: 'Pneu',
      },
      {
        codigo: 'sem_regra',
        rotulo: 'Outra?',
        problemaQuando: 'sim',
        abreChamado: false,
        categoriaChamado: null,
      },
    ]);
    expect(m.itens).toEqual([{ codigo: 'farol', rotulo: 'Farol', bloco: 'Luzes' }]);
  });
});

// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
describeComBanco('ChecklistModelosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ChecklistModelosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('C1 vigente com 5 fotos, as 4 perguntas da semana e itens OK/NOK', async () => {
    const m = await repo.vigente();
    expect(m?.id).toBe(MODELO_C1);
    expect(m?.fotos).toHaveLength(5);
    expect(m?.perguntas.map((p) => p.codigo)).toEqual([
      'barulho_defeito',
      'luz_alerta',
      'pneus_bom_estado',
      'dano_lataria',
    ]);
    expect(m?.perguntas.find((p) => p.codigo === 'pneus_bom_estado')).toMatchObject({
      problemaQuando: 'nao',
      categoriaChamado: 'Pneu',
    });
    expect(m?.itens.length).toBeGreaterThan(10);
  });
});
