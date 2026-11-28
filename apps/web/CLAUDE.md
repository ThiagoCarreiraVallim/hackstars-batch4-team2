# apps/web · Next.js (e packages/ui)

Next.js 16 (App Router, Turbopack), React 19, Tailwind 4. Gestão (desktop) na raiz; PWA dos
condutores em `/campo` (mobile-first; o offline-first entra com F03, R8).

- Server Components por padrão; `'use client'` só onde há estado ou evento.
- `page.tsx`, `layout.tsx` e `route.ts` ficam finos: a lógica vai para `src/lib/` com teste
  (a guarda do pre-commit só isenta os arquivos especiais do Next). Alias `@/` = `src/`.
- Pacote interno novo usado aqui (ex.: `@frota/domain`): adicione em `dependencies` e em
  `transpilePackages` do `next.config.ts`, senão o build quebra.
- Logto: `getLogtoConfig()` lê o ambiente na hora do uso, nunca no import, para o build rodar
  sem Logto e sem rede. Página que lê a sessão leva `export const dynamic = 'force-dynamic'`.
- Autorização no servidor com `can(user, 'escopo')` de `@frota/auth`; esconder botão não basta.
- Ambiente em `apps/web/.env.local` (modelo: `.env.example`). `S3_*` e segredos só no
  servidor; nada sensível com prefixo `NEXT_PUBLIC_`.
- Teste de componente sem DOM: `renderToStaticMarkup` (veja `packages/ui/src/button.test.tsx`).

## Design system

- Cores só por token (`packages/ui/src/theme.css`): `bg-primary`, `text-ink`, `bg-accent`,
  `bg-background`, `border-border`, `text-foreground`, `text-muted`.
- Componente compartilhado em `packages/ui/src` (ex.: `Button`, variantes `primary`, `accent`,
  `ghost`), com teste `.test.tsx`.
- Alvo de toque ≥ 44 px (`min-h-11`, R9), formulários curtos, textos em pt-BR.
- CPF/CNH sempre com `mascararCpf`/`mascararCnh`; rotas e telemetria só com `telemetria:ler`
  (R6).
- Dado de integração mostra origem e atualidade ("Prime · há 2 h", F01).
- Sugestão automática (alerta, IA) só vale depois que uma pessoa autorizada confirma (R10).

Skill: `tela-design-system`.
