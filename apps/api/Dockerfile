# API da frota (NestJS). Contexto do build = raiz do repo:
#   docker build -f apps/api/Dockerfile -t frota-api .
# Os pacotes @frota/* entram no bundle do tsup; a imagem final só leva as dependências de
# runtime de apps/api (pnpm deploy --prod).
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @frota/api... \
  && pnpm --filter @frota/api build \
  && pnpm --filter @frota/api deploy --prod --legacy /out \
  && cp -r apps/api/dist /out/dist \
  && cp -r packages/db/drizzle /out/drizzle

# Migração antes da API (serviço "migrate" do compose de produção):
#   docker run --rm -e DATABASE_URL=... [-e SEED_SIMULADO=1] frota-api node dist/migrar.cli.js
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=4000
COPY --from=build /out /app
# STORAGE_DRIVER=local (sem S3): volume em /app/.storage, criado do node para ele gravar
RUN mkdir -p /app/.storage && chown node:node /app/.storage
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/saude').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--enable-source-maps", "dist/main.js"]
