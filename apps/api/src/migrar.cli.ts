// Migração (e seed opcional) do banco do app, antes da API subir. Na imagem da API:
//   node dist/migrar.cli.js
// Serviço one-shot `migrate` do infra/deploy/docker-compose.prod.yml (a api espera ele
// terminar com sucesso). Ambiente:
//   DATABASE_URL   obrigatório
//   MIGRACOES_DIR  pasta das migrações; padrão ../drizzle ao lado de dist/ (a imagem copia
//                  packages/db/drizzle para /app/drizzle)
//   SEED_SIMULADO  1 grava os dados simulados da demo (idempotente)
import { fileURLToPath } from 'node:url';
import { flagLigada, migrarBanco } from '@frota/db/migrar';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('migrar: defina DATABASE_URL');
  process.exit(1);
}

await migrarBanco({
  url,
  pastaMigracoes:
    process.env.MIGRACOES_DIR || fileURLToPath(new URL('../drizzle', import.meta.url)),
  seed: flagLigada(process.env.SEED_SIMULADO),
});
