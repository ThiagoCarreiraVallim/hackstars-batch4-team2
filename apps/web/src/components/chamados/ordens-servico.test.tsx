import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/operacao-api/acoes', () => ({ acaoCadastrarOs: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ordemServicoSchema } from '@/lib/operacao-api/api';
import { ordemApi } from '@/lib/operacao-api/__fixtures__/respostas';
import { OrdensCarregando, OrdensServico } from './ordens-servico';

const ordem = ordemServicoSchema.parse(ordemApi({ chamado_protocolo: 'OS-20261127-0002' }));
const ok = (ordens = [ordem]) => ({ ok: true as const, ordens });

describe('OrdensServico', () => {
  it('lista as OS da API e mostra o cadastro manual', () => {
    const html = renderToStaticMarkup(<OrdensServico carga={ok()} podeOs hoje="2026-11-28" />);
    expect(html).toContain('Ordens de serviço');
    expect(html).toContain('OS-20261128-0003');
    expect(html).toContain('TST-1A23');
    expect(html).toContain('chamado OS-20261127-0002');
    expect(html).toContain('Aberta');
    expect(html).toContain('prazo 01/12/2026');
    expect(html).toContain('Fulano Teste');
    expect(html).toContain('Cadastrar OS manualmente');
    expect(html).toMatch(/<option value="manutencao" selected=""/);
    expect(html).toContain('min="2026-11-28"');
    expect(html).not.toContain('simulad');
  });

  it('vazio e sem permissão de editar: só consulta', () => {
    const html = renderToStaticMarkup(<OrdensServico carga={ok([])} podeOs={false} hoje="x" />);
    expect(html).toContain('Nenhuma OS cadastrada.');
    expect(html).toContain('Seu perfil só consulta as ordens de serviço.');
    expect(html).not.toContain('Cadastrar OS manualmente');
  });

  it('valor final tem prioridade; sem valor e sem veículo mostram travessão', () => {
    const final = ordemServicoSchema.parse(ordemApi({ valor_final: 999, situacao: 'concluida' }));
    const nada = ordemServicoSchema.parse(
      ordemApi({ id: 'o2', valor_previsto: null, placa: null, veiculo_id: null, prazo: null }),
    );
    const html = renderToStaticMarkup(
      <OrdensServico carga={ok([final, nada])} podeOs={false} hoje="x" />,
    );
    expect(html).toContain('999,00');
    expect(html).toContain('Concluída');
    expect(html).toContain('—');
  });

  it('erro da API e sem permissão de ver', () => {
    const erro = renderToStaticMarkup(
      <OrdensServico carga={{ ok: false, proibido: false, erro: 'fora do ar' }} podeOs hoje="x" />,
    );
    expect(erro).toContain('Não foi possível carregar as ordens de serviço.');
    expect(erro).toContain('fora do ar');
    expect(erro).toContain('Cadastrar OS manualmente');
    const proibido = renderToStaticMarkup(
      <OrdensServico carga={{ ok: false, proibido: true, erro: 'x' }} podeOs hoje="x" />,
    );
    expect(proibido).toContain('Sem permissão');
    expect(proibido).not.toContain('Cadastrar OS');
  });

  it('carregando', () => {
    expect(renderToStaticMarkup(<OrdensCarregando />)).toContain('Carregando ordens de serviço');
  });
});
