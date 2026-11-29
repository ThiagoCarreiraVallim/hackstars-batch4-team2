import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acoes-gestao', () => ({ acaoCadastrarOs: vi.fn() }));

import { OrdensServico } from './ordens-servico';

const ordem = {
  id: 'os1',
  numero: 101,
  data: new Date('2026-11-20T12:00:00.000Z'),
  placa: 'TST1A23',
  tipo: 'corretiva',
  descricao: 'Troca de pastilha',
  prestador: null,
  custo: 350,
  km: null,
  chamadoNumero: null,
  criadoPor: 'Fulano Teste',
} as never;

describe('OrdensServico', () => {
  it('lista as OS e mostra o cadastro manual com padrões vazios', () => {
    const html = renderToStaticMarkup(<OrdensServico ordens={[ordem]} podeOs />);
    expect(html).toContain('Ordens de serviço');
    expect(html).toContain('#101');
    expect(html).toContain('TST-1A23');
    expect(html).toContain('Cadastrar OS manualmente');
    expect(html).toContain('value="2026-11-28"');
    expect(html).toMatch(/<option value="corretiva" selected=""/);
    expect(html).not.toMatch(/id="os-placa"[^>]*value=/);
  });
  it('sem permissão de editar: só consulta; lista vazia', () => {
    const html = renderToStaticMarkup(<OrdensServico ordens={[]} podeOs={false} />);
    expect(html).toContain('Seu perfil só consulta as ordens de serviço.');
    expect(html).toContain('Nenhuma OS cadastrada.');
    expect(html).not.toContain('Cadastrar OS manualmente');
  });
});
