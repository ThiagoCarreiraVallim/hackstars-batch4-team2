import { Router } from 'express';
import type { VeiculoController } from '../controllers/veiculo.controller';
import type { UsuarioController } from '../controllers/usuario.controller';
import type { AuthMiddleware } from '../middlewares/auth.middleware';

export function createRoutes(deps: {
  veiculos: Pick<VeiculoController, 'listar' | 'buscarPorId'>;
  usuarios: Pick<UsuarioController, 'listar' | 'buscarPorId' | 'criar' | 'atualizar' | 'excluir'>;
  auth: Pick<AuthMiddleware, 'exigir'>;
}) {
  const { veiculos, usuarios, auth } = deps;
  const router = Router();
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  router.get('/veiculos', veiculos.listar);
  router.get('/veiculos/:id', veiculos.buscarPorId);

  const gerirUsuarios = auth.exigir('usuarios:gerir');
  router.get('/usuarios', gerirUsuarios, usuarios.listar);
  router.post('/usuarios', gerirUsuarios, usuarios.criar);
  router.get('/usuarios/:id', gerirUsuarios, usuarios.buscarPorId);
  router.patch('/usuarios/:id', gerirUsuarios, usuarios.atualizar);
  router.delete('/usuarios/:id', gerirUsuarios, usuarios.excluir);
  return router;
}
