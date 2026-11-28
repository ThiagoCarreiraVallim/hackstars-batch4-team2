import express, { type ErrorRequestHandler } from 'express';
import { UsuarioController } from './controllers/usuario.controller';
import { VeiculoController } from './controllers/veiculo.controller';
import { HttpError } from './lib/errors';
import type { AuthMiddleware } from './middlewares/auth.middleware';
import type { AuditoriaRepository } from './repositories/auditoria.repository';
import type { VeiculoRepository } from './repositories/veiculo.repository';
import { createRoutes } from './routes';
import { UsuarioService } from './services/usuario.service';
import { VeiculoService } from './services/veiculo.service';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ erro: err.message });
    return;
  }
  // corpo JSON malformado (express.json)
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ erro: 'JSON inválido' });
    return;
  }
  console.error(err);
  res.status(500).json({ erro: 'Erro interno' });
};

/** Monta o app com as dependências injetadas (repositories), o que facilita os testes. */
export function createApp(deps: {
  veiculoRepository: Pick<VeiculoRepository, 'listar' | 'buscarPorId'>;
  usuarioRepository: ConstructorParameters<typeof UsuarioService>[0];
  auditoriaRepository: Pick<AuditoriaRepository, 'registrar'>;
  auth: Pick<AuthMiddleware, 'exigir'>;
}) {
  const app = express();
  app.use(express.json());
  app.use(
    createRoutes({
      veiculos: new VeiculoController(new VeiculoService(deps.veiculoRepository)),
      usuarios: new UsuarioController(
        new UsuarioService(deps.usuarioRepository, deps.auditoriaRepository),
      ),
      auth: deps.auth,
    }),
  );
  app.use(errorHandler);
  return app;
}
