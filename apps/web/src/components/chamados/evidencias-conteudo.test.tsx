import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SHA_FOTO, chamado } from '@/lib/chamados-api/__fixtures__/chamado';
import { EvidenciasConteudo, hrefEvidencia } from './evidencias-conteudo';

describe('EvidenciasConteudo', () => {
  it('tabela com link pelo route handler, tipo, data e SHA-256 curto com o completo', () => {
    const c = chamado();
    const html = renderToStaticMarkup(<EvidenciasConteudo chamado={c} />);
    for (const col of ['Arquivo', 'Tipo', 'Data e hora', 'Código']) expect(html).toContain(col);
    expect(html).toContain(`href="/api/chamados/${c.id}/evidencias/${c.evidencias[0]!.id}"`);
    expect(html).toContain('pneu.jpg');
    expect(html).toContain('Foto');
    expect(html).toContain('26/11 08:00');
    expect(html).toContain(`>${SHA_FOTO.slice(0, 12)}</button>`);
    expect(html).toContain(`aria-label="SHA-256 ${SHA_FOTO}"`);
    expect(html).toContain(
      'Integridade: o código muda se o arquivo for alterado. Serve de prova para contestar cobranças.',
    );
  });
  it('sem evidência: mensagem própria e sem tabela', () => {
    const html = renderToStaticMarkup(<EvidenciasConteudo chamado={chamado({ evidencias: [] })} />);
    expect(html).toContain('Este chamado não tem evidências anexadas.');
    expect(html).not.toContain('<table');
    expect(html).not.toContain('Integridade');
  });
  it('mostra o histórico como linha do tempo', () => {
    const c = chamado({
      historico: [
        ...chamado().historico.map((e) => ({
          em: e.em,
          ator_nome: e.atorNome,
          de_etapa: e.deEtapa,
          para_etapa: e.paraEtapa,
          responsavel: e.responsavel,
          texto: e.texto,
        })),
        {
          em: '2026-11-26T14:00:00.000Z',
          ator_nome: null,
          de_etapa: 'novo',
          para_etapa: 'em_tratamento',
          responsavel: 'Borracharia',
          texto: 'Em tratamento: Borracharia',
        },
      ],
    });
    const html = renderToStaticMarkup(<EvidenciasConteudo chamado={c} />);
    expect(html).toContain('aria-label="Histórico do chamado"');
    expect(html).toContain('Aberto por WhatsApp com 1 evidência');
    expect(html).toContain('por Fulano Teste');
    expect(html).toContain('Em tratamento: Borracharia');
    expect(html).toContain('bg-info');
  });
  it('histórico vazio', () => {
    const html = renderToStaticMarkup(<EvidenciasConteudo chamado={chamado({ historico: [] })} />);
    expect(html).toContain('Sem eventos registrados.');
  });
  it('codifica os ids no link', () => {
    expect(hrefEvidencia('a/b', 'c d')).toBe('/api/chamados/a%2Fb/evidencias/c%20d');
  });
});
