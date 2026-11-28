import { createLogtoTokenVerifier } from '@frota/auth';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app';
import { loadConfig } from './lib/config';
import { LogtoManagementClient } from './lib/logto-management.client';
import { AuthMiddleware } from './middlewares/auth.middleware';
import { AuditoriaRepository } from './repositories/auditoria.repository';
import { UsuarioRepository } from './repositories/usuario.repository';
import { VeiculoRepository } from './repositories/veiculo.repository';

const config = loadConfig();
const prisma = new PrismaClient();
const verificar = createLogtoTokenVerifier({
  endpoint: config.logto.endpoint,
  audience: config.apiResource,
});

const app = createApp({
  veiculoRepository: new VeiculoRepository(prisma),
  usuarioRepository: new UsuarioRepository(new LogtoManagementClient(config.logto)),
  auditoriaRepository: new AuditoriaRepository(prisma),
  auth: new AuthMiddleware(verificar, config.authDisabled),
});

if (config.authDisabled) console.warn('AUTH_DISABLED=1: rotas protegidas sem token (só dev).');
app.listen(config.port, () => {
  console.log(`API em http://localhost:${config.port}`);
});
