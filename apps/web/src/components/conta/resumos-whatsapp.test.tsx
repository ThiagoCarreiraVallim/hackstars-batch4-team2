import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ResumosWhatsapp } from '@/lib/resumos-whatsapp/api';

vi.mock('@/lib/resumos-whatsapp/acoes', () => ({ alterarResumoAcao: vi.fn() }));

const { ResumosWhatsappSecao } = await import('./resumos-whatsapp');

const base: ResumosWhatsapp = {
  whatsapp: { telefone: true, consentimento: true },
  assinaturas: [
    {
      tipo: 'semanal_filial',
      titulo: 'Resumo semanal da filial',
      descricao: 'Gasto da semana contra a anterior.',
      ativo: true,
      agenda: 'Toda segunda às 08:00',
      disponivel: true,
      ultimoEnvioEm: null,
    },
    {
      tipo: 'diario_bloqueios',
      titulo: 'Bloqueios do dia',
      descricao: 'Bloqueios de ontem.',
      ativo: false,
      agenda: 'Todo dia às 07:00',
      disponivel: true,
      ultimoEnvioEm: null,
    },
  ],
};

describe('ResumosWhatsappSecao', () => {
  it('um interruptor por resumo, com a agenda e o estado', () => {
    const html = renderToStaticMarkup(<ResumosWhatsappSecao inicial={base} />);
    expect(html).toContain('Resumos no WhatsApp');
    expect(html).toContain('Toda segunda às 08:00');
    expect(html).toContain('aria-label="Desligar resumo semanal da filial"');
    expect(html).toContain('aria-label="Ligar bloqueios do dia"');
    expect(html.match(/role="switch"/g)).toHaveLength(2);
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('min-h-11');
    expect(html).not.toContain('role="status"');
  });

  it('avisa o que falta e trava o que saiu do perfil', () => {
    const html = renderToStaticMarkup(
      <ResumosWhatsappSecao
        inicial={{
          whatsapp: { telefone: true, consentimento: false },
          assinaturas: [{ ...base.assinaturas[1]!, disponivel: false }],
        }}
      />,
    );
    expect(html).toContain('responda SIM');
    expect(html).toContain('Não está mais disponível para o seu perfil');
    expect(html).toContain('disabled=""');
  });
});
