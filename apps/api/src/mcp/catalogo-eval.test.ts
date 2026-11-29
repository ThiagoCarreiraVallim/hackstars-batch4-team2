// O cenário da suíte de avaliação do agente analítico (#103) responde com este tools/list,
// sem API nem banco. O arquivo fica em apps/agent/eval/analitico/catalogo.json e este teste
// falha se o catálogo do /mcp mudar sem ele. Para regravar:
//   ATUALIZAR_CATALOGO_EVAL=1 pnpm --filter @frota/api exec vitest run src/mcp/catalogo-eval
// (depois, `pnpm exec prettier --write apps/agent/eval/analitico/catalogo.json`)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { sessao } from '../__fixtures__/mcp';
import type { AuditoriaService } from '../core/auditoria.service';
import { criarFerramentas, type ServicosFerramentas } from './ferramentas/catalogo';
import { McpService } from './mcp.service';

const ARQUIVO = fileURLToPath(
  new URL('../../../agent/eval/analitico/catalogo.json', import.meta.url),
);
// níveis que usam o assistente (#127); o Operacional não vê ferramenta nenhuma
const PAPEIS = ['gestor_filial', 'gestao_frota', 'diretoria'] as const;

function snapshot() {
  const mcp = new McpService(
    criarFerramentas({} as ServicosFerramentas),
    {} as unknown as AuditoriaService,
  );
  return {
    _comentario:
      'Gerado por apps/api/src/mcp/catalogo-eval.test.ts (tools/list do /mcp). Não edite à mão.',
    ferramentas: mcp.listar(sessao('gestao_frota')).tools,
    por_papel: Object.fromEntries(
      PAPEIS.map((p) => [p, mcp.listar(sessao(p)).tools.map((t) => t.name)]),
    ),
  };
}

describe('catálogo da avaliação do agente (#103)', () => {
  it('apps/agent/eval/analitico/catalogo.json é o tools/list atual', () => {
    const atual = snapshot();
    if (process.env.ATUALIZAR_CATALOGO_EVAL === '1') {
      writeFileSync(ARQUIVO, `${JSON.stringify(atual, null, 2)}\n`, 'utf8');
    }
    // compara o conteúdo, não o texto: o Prettier formata o arquivo no commit
    expect(JSON.parse(readFileSync(ARQUIVO, 'utf8'))).toEqual(atual);
  });
});
