import { describe, expect, it } from 'vitest';
import { lerModalQr, urlInicio } from './campo-inicio';

describe('modal de QR do início', () => {
  it('fechado sem ?qr ou com valor desconhecido', () => {
    expect(lerModalQr({}, 'QBX-4F21')).toBeNull();
    expect(lerModalQr({ qr: 'xpto' }, 'QBX-4F21')).toBeNull();
  });

  it('mirar e lido usam a placa da semana por padrão', () => {
    expect(lerModalQr({ qr: 'mirar' }, 'QBX-4F21')).toEqual({
      etapa: 'mirar',
      placa: 'QBX4F21',
      erro: null,
    });
    expect(lerModalQr({ qr: 'lido' }, 'QBX-4F21')?.placa).toBe('QBX4F21');
  });

  it('placa digitada é normalizada; inválida volta para digitar com erro', () => {
    expect(lerModalQr({ qr: 'lido', placa: 'raa-8b13' }, 'QBX-4F21')?.placa).toBe('RAA8B13');
    expect(lerModalQr({ qr: 'lido', placa: '12' }, 'QBX-4F21')).toEqual({
      etapa: 'placa',
      placa: '12',
      erro: 'Placa inválida. Confira as letras e números.',
    });
  });

  it('URL mantém o cenário da demo', () => {
    expect(urlInicio('bloqueio')).toBe('/campo?demo=bloqueio');
    expect(urlInicio('vespera', { qr: 'mirar' })).toBe('/campo?demo=vespera&qr=mirar');
  });
});
