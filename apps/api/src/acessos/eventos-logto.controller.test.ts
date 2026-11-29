import { describe, expect, it, vi } from 'vitest';
import type { AcessosService } from './acessos.service';
import { EventosLogtoController } from './eventos-logto.controller';

describe('EventosLogtoController', () => {
  it('repassa o corpo cru e a assinatura ao service', async () => {
    const eventoLogto = vi.fn().mockResolvedValue(undefined);
    const c = new EventosLogtoController({ eventoLogto } as unknown as AcessosService);
    const rawBody = Buffer.from('{}');
    await c.receber({ rawBody } as never, 'assinatura');
    expect(eventoLogto).toHaveBeenCalledWith(rawBody, 'assinatura');
  });
});
