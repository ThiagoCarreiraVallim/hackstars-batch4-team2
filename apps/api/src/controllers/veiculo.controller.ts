import type { Request, Response } from 'express';
import { z } from 'zod';
import { HttpError } from '../lib/errors';
import type { VeiculoService } from '../services/veiculo.service';

const paramsSchema = z.object({ id: z.uuid() });

/** Camada HTTP: valida a entrada e delega ao service. */
export class VeiculoController {
  constructor(private readonly service: Pick<VeiculoService, 'listar' | 'buscarPorId'>) {}

  // Arrow functions mantêm o `this` quando o Express chama o método.
  listar = async (_req: Request, res: Response): Promise<void> => {
    res.json(await this.service.listar());
  };

  buscarPorId = async (req: Request, res: Response): Promise<void> => {
    const params = paramsSchema.safeParse(req.params);
    if (!params.success) throw new HttpError(400, 'Id inválido');
    res.json(await this.service.buscarPorId(params.data.id));
  };
}
