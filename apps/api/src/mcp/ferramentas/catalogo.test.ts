import { describe, expect, it } from 'vitest';
import { CONDUTOR, DIRETORIA, FROTA, GESTOR, sessao } from '../../__fixtures__/mcp';
import { esquemaEntrada, podeUsar } from '../ferramenta';
import { criarFerramentas, type ServicosFerramentas } from './catalogo';

const catalogo = criarFerramentas({} as ServicosFerramentas);
const nomesPara = (u: Parameters<typeof podeUsar>[1]) =>
  catalogo.filter((f) => podeUsar(f, u)).map((f) => f.nome);

describe('catálogo MCP', () => {
  it('tem as 15 leituras da primeira leva e os 2 arquivos, em snake_case e com nomes únicos', () => {
    const nomes = catalogo.map((f) => f.nome);
    expect(nomes).toEqual([
      'gastos_por_periodo',
      'bloqueios_por_periodo',
      'economia_combustivel',
      'opcoes_filtro',
      'nota_da_frota',
      'metas_status',
      'ranking_filiais',
      'checklists_semana',
      'chamados_resumo',
      'buscar_veiculo',
      'ficha_veiculo',
      'abastecimentos_veiculo',
      'precos_rede',
      'conciliacao_km',
      'fechamento_mes',
      'gerar_relatorio',
      'gerar_grafico',
    ]);
    expect(new Set(nomes).size).toBe(nomes.length);
    for (const f of catalogo) {
      expect(f.nome).toMatch(/^[a-z]+(_[a-z0-9]+)*$/);
      expect(f.titulo.length).toBeGreaterThan(3);
      expect(f.descricao.length).toBeLessThan(400);
      const schema = esquemaEntrada(f);
      expect(schema.type, f.nome).toBe('object');
      // propriedades em snake_case para o modelo
      for (const p of Object.keys((schema.properties as object) ?? {})) {
        expect(p, `${f.nome}.${p}`).toMatch(/^[a-z0-9_]+$/);
      }
    }
  });

  it('filtra por papel: condutor nada; gestor sem ranking e fechamento; diretoria sem checklist', () => {
    expect(nomesPara(CONDUTOR)).toEqual([]);
    expect(nomesPara(sessao('prestador'))).toEqual([]);
    const gestor = nomesPara(GESTOR);
    expect(gestor).toHaveLength(15);
    expect(gestor).not.toContain('ranking_filiais');
    expect(gestor).not.toContain('fechamento_mes');
    expect(nomesPara(FROTA)).toHaveLength(17);
    const diretoria = nomesPara(DIRETORIA);
    expect(diretoria).toHaveLength(16);
    expect(diretoria).not.toContain('checklists_semana');
    // admin de TI tem painel:ler, mas não veículos nem checklists
    expect(nomesPara(sessao('admin_ti'))).not.toContain('ficha_veiculo');
  });
});
