import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { D_SERV, F_ALFA, METAS } from '@/lib/metas/__fixtures__/respostas';
import { metasListaSchema } from '@/lib/metas/api';
import { EditarMetas, valorAtual } from './editar-metas';

const metas = metasListaSchema.parse(METAS);

describe('EditarMetas', () => {
  it('valor atual da meta (mais recente) com vírgula decimal', () => {
    expect(valorAtual(metas, null, null, 'custo_km')).toBe('1,2');
    expect(valorAtual(metas, null, D_SERV, 'combustivel')).toBe('900');
    expect(valorAtual(metas, F_ALFA, D_SERV, 'combustivel')).toBe('');
  });

  it('botão "Editar metas" (o Sheet abre no clique)', () => {
    const html = renderToStaticMarkup(
      <EditarMetas
        filiais={[{ id: F_ALFA, cidade: 'Alfa' }]}
        departamentos={[{ id: D_SERV, nome: 'Serviços' }]}
        metas={metas}
        mes="2026-12"
        acao={vi.fn()}
      />,
    );
    expect(html).toContain('Editar metas');
  });
});
