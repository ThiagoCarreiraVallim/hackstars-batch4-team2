// Entrypoint: lê o ambiente, sobe a API. Lógica fica em app.ts (testada).
import { Logger } from '@nestjs/common';
import { criarApp } from './app';
import { carregarConfig } from './config/config';

export async function iniciar(env: Record<string, string | undefined> = process.env) {
  const config = carregarConfig(env);
  const app = await criarApp({ config });
  await app.listen(config.PORT);
  new Logger('api').log(`Frota API em http://localhost:${config.PORT} (Swagger em /docs)`);
  return app;
}

if (process.env.NODE_ENV !== 'test') {
  await iniciar();
}
