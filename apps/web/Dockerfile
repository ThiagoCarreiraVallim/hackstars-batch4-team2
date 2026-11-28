# Web (Next.js 16, standalone). O contexto é a RAIZ do monorepo:
#   docker build -f apps/web/Dockerfile -t frota-web .
#   docker run --rm -p 3000:3000 --env-file apps/web/.env.local frota-web
# Ambiente (Logto, S3, Evolution) só em runtime: a imagem não carrega segredo nenhum.
ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    HUSKY=0 \
    NEXT_TELEMETRY_DISABLED=1 \
    TURBO_TELEMETRY_DISABLED=1
# libc6-compat: binários nativos (sharp, oxide do Tailwind) no Alpine
RUN apk add --no-cache libc6-compat && corepack enable
WORKDIR /repo

# 1. baixa os pacotes só com o lockfile (camada em cache enquanto o lockfile não muda)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm fetch --frozen-lockfile

# 2. instala só o web e as dependências dele (offline) e gera o build standalone
FROM deps AS build
COPY . .
RUN pnpm install --frozen-lockfile --offline --filter "@frota/web..."
ENV NEXT_OUTPUT_STANDALONE=1
RUN pnpm --filter @frota/web build && mkdir -p apps/web/public

# 3. runtime: só o servidor rastreado pelo Next, sem pnpm nem fontes
FROM node:${NODE_VERSION} AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://localhost:3000/',{redirect:'manual'}).then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "apps/web/server.js"]
