import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DadosTelao } from '@/lib/telao';
import { PainelTelaoView } from './painel-telao';

const DADOS: DadosTelao = {
  atualizadoEm: new Date('2026-11-30T15:05:00Z'),
  painel: {
    ok: true,
    dados: {
      kpis: [{ rotulo: 'Chamados abertos', valor: '7', variacao: '2 fora', tom: 'critico' }],
      excecoes: [{ id: 'x', rotulo: 'Bloqueado', tom: 'critico', texto: '2 veículos bloqueados' }],
    },
  },
  checklists: {
    ok: true,
    dados: {
      total: 12,
      porStatus: { entregue: 9, pendente: 1, vence_24h: 0, em_aprovacao: 0, bloqueado: 2 },
      bloqueados: ['QBX4F21', 'RAC2J09'],
    },
  },
  chamados: {
    ok: true,
    dados: {
      abertos: 2,
      atrasados: 1,
      recentes: [
        {
          id: 'c1',
          protocolo: 'CH-0001',
          placa: 'QBX4F21',
          categoria: 'Mecânica',
          etapa: 'em_tratamento',
          atrasado: true,
          abertoEm: new Date('2026-11-29T10:00:00Z'),
        },
      ],
    },
  },
  gastos: {
    ok: true,
    dados: {
      mes: '2026-11',
      rotuloMes: 'nov/2026',
      combustivel: 1000,
      manutencao: 500,
      locacao: 0,
      total: 1500,
    },
  },
};

describe('PainelTelaoView', () => {
  it('KPIs, checklist, chamados, gasto do mês e exceções', () => {
    const html = renderToStaticMarkup(<PainelTelaoView dados={DADOS} />);
    expect(html).toContain('Chamados abertos');
    expect(html).toContain('de 12 entregues');
    expect(html).toContain('QBX-4F21, RAC-2J09');
    expect(html).toContain('CH-0001');
    expect(html).toContain('atrasado');
    expect(html).toContain('Gasto do mês · nov/2026');
    expect(html).toMatch(/R\$\s1\.500,00/);
    expect(html).toContain('2 veículos bloqueados');
    expect(html).toContain('Atualizado em 30/11 11:05');
    expect(html).not.toContain('simulado');
  });

  it('bloco com erro mostra o aviso e mantém os outros; vazios têm texto próprio', () => {
    const html = renderToStaticMarkup(
      <PainelTelaoView
        dados={{
          ...DADOS,
          painel: { ok: false, erro: 'Sem painel:ler.' },
          gastos: { ok: false, erro: 'Caiu.' },
          checklists: {
            ok: true,
            dados: { ...DADOS.checklists, total: 0 } as never,
          },
          chamados: { ok: true, dados: { abertos: 0, atrasados: 0, recentes: [] } },
        }}
      />,
    );
    expect(html).toContain('Não foi possível carregar: Sem painel:ler.');
    expect(html).toContain('Não foi possível carregar: Caiu.');
    expect(html).toContain('Nenhum veículo no seu escopo.');
    expect(html).toContain('Nenhum chamado aberto.');
    expect(html).not.toContain('O que resolver hoje');
  });
});
