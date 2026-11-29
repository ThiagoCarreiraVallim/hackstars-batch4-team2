import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { F1, F3, FECHAMENTO, filialApi } from '@/lib/fechamento/__fixtures__/resposta';
import { fechamentoSchema } from '@/lib/fechamento/tela';
import { TelaFechamento } from './tela-fechamento';

const dados = fechamentoSchema.parse(FECHAMENTO);
const tela = (o: Partial<Parameters<typeof TelaFechamento>[0]> = {}) =>
  renderToStaticMarkup(
    <TelaFechamento
      dados={dados}
      filtros={{ mes: '2026-10' }}
      meses={['2026-11', '2026-10']}
      podeFechar
      podeReabrir={false}
      acaoFechar={vi.fn()}
      acaoReabrir={vi.fn()}
      {...o}
    />,
  );

describe('TelaFechamento', () => {
  it('filiais, situação e a filial em revisão com pendência e justificativa para fechar', () => {
    const html = tela();
    for (const t of [
      'Fechamento de out/2026',
      'Sinop',
      'Sorriso',
      'Em revisão',
      'Fatura da locadora sem valor',
      'Por que fechar com pendências?',
      'Fechar out/2026 de Sorriso',
    ])
      expect(html).toContain(t);
  });

  it('pronta: fecha sem justificativa', () => {
    const html = tela({ filtros: { mes: '2026-10', selecionada: F1 } });
    expect(html).toContain('Nada pendente.');
    expect(html).toContain('Fechar out/2026 de Sinop');
    expect(html).not.toContain('Por que fechar com pendências?');
  });

  it('fechada: hash que confere e reabrir só para quem aprova', () => {
    const sem = tela({ filtros: { mes: '2026-10', selecionada: F3 } });
    expect(sem).toContain('Pacote verificável');
    expect(sem).toContain('✓ Confere');
    expect(sem).not.toContain('Reabrir o mês');
    const com = tela({
      filtros: { mes: '2026-10', selecionada: F3 },
      podeReabrir: true,
      podeFechar: false,
    });
    expect(com).toContain('Reabrir o mês');
    const alterado = fechamentoSchema.parse({
      ...FECHAMENTO,
      filiais: [
        filialApi({
          situacao: 'assinado',
          sha256: 'cd'.repeat(32),
          hash_confere: false,
          reaberto: false,
        }),
      ],
    });
    expect(tela({ dados: alterado })).toContain('✗ Não confere');
  });

  it('links da tabela abrem a filial no painel e mantêm o filtro global', () => {
    const E1 = 'ea000000-0000-4000-8000-000000000001';
    const html = tela({ filtros: { mes: '2026-10', global: { empresas: [E1] } } });
    expect(html).toContain(
      `href="/fechamento?mes=2026-10&amp;selecionada=${F1}&amp;empresa=${E1}"`,
    );
    expect(html).toContain(`href="/fechamento?mes=2026-11&amp;empresa=${E1}"`);
  });

  it('reaberta e sem filiais na área', () => {
    const reaberto = fechamentoSchema.parse({
      ...FECHAMENTO,
      filiais: [filialApi({ situacao: 'em_revisao', reaberto: true })],
    });
    expect(tela({ dados: reaberto })).toContain('Reaberto para revisão.');
    expect(tela({ dados: { ...dados, filiais: [] } })).toContain('Nenhuma filial na sua área.');
  });
});
