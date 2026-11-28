import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { lerQrVeiculo } from '@/lib/dados';
import { ModalQrVeiculo } from './modal-qr';

const urls = {
  fechar: '/campo?demo=vespera',
  mirar: '/campo?demo=vespera&qr=mirar',
  lido: '/campo?demo=vespera&qr=lido',
  placa: '/campo?demo=vespera&qr=placa',
  acao: '/campo',
};

describe('ModalQrVeiculo', () => {
  it('mirar: diálogo com moldura, simulação e opção de digitar a placa', () => {
    const html = renderToStaticMarkup(
      <ModalQrVeiculo
        modal={{ etapa: 'mirar', placa: 'QBX4F21', erro: null }}
        leitura={null}
        urls={urls}
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Simular leitura do QR');
    expect(html).toContain(`href="${urls.placa.replace('&', '&amp;')}"`);
    expect(html).toContain('aria-label="Fechar"');
  });

  it('placa: formulário GET com cenário e erro acessível', () => {
    const html = renderToStaticMarkup(
      <ModalQrVeiculo
        modal={{ etapa: 'placa', placa: '12', erro: 'Placa inválida.' }}
        leitura={null}
        urls={urls}
        ocultos={{ demo: 'vespera' }}
      />,
    );
    expect(html).toContain('method="get"');
    expect(html).toContain('name="demo" value="vespera"');
    expect(html).toContain('name="qr" value="lido"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-invalid="true"');
  });

  it('lido: confirma o veículo e leva ao checklist; placa fora da frota avisa', async () => {
    const leitura = await lerQrVeiculo('QBX-4F21');
    expect(leitura?.condutorDaSemana).toBe(true);
    const html = renderToStaticMarkup(
      <ModalQrVeiculo
        modal={{ etapa: 'lido', placa: 'QBX4F21', erro: null }}
        leitura={leitura}
        urls={urls}
      />,
    );
    expect(html).toContain('QBX-4F21');
    expect(html).toContain('você');
    expect(html).toContain('Começar checklist');
    expect(html).toContain('/campo/checklist?veiculo=QBX4F21');
    const fora = renderToStaticMarkup(
      <ModalQrVeiculo
        modal={{ etapa: 'lido', placa: 'ZZZ9Z99', erro: null }}
        leitura={null}
        urls={urls}
      />,
    );
    expect(fora).toContain('não está na frota');
    expect(await lerQrVeiculo('ZZZ9Z99')).toBeNull();
  });

  it('veículo de outro condutor pede a passagem', async () => {
    const leitura = (await lerQrVeiculo('RAA8B13'))!;
    const html = renderToStaticMarkup(
      <ModalQrVeiculo
        modal={{ etapa: 'lido', placa: 'RAA8B13', erro: null }}
        leitura={leitura}
        urls={urls}
      />,
    );
    expect(html).toContain('outro condutor');
    expect(html).toContain('Faça a passagem');
  });
});
