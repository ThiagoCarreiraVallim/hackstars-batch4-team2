---
name: tela-design-system
description: Cria ou altera telas e componentes React em apps/web e packages/ui (páginas de gestão no desktop ou do PWA /campo no celular) com os tokens da marca no Tailwind 4, alvo de toque de 44 px, textos em pt-BR, mascaramento LGPD e checagem de permissão no servidor. Use para qualquer trabalho de interface.
---

# Tela no padrão do design system

## Estrutura

- Página em `apps/web/src/app/<rota>/page.tsx`, fina. Lógica (formatar, filtrar, montar dados)
  em `apps/web/src/lib/<nome>.ts` com teste.
- Componente reutilizável: `packages/ui/src/<nome>.tsx` + `<nome>.test.tsx`, exportado em
  `src/index.ts`. Componente de uma tela só: `apps/web/src/components/<nome>.tsx` + teste.
- Server Component por padrão; `'use client'` só para estado ou evento. Página que lê a
  sessão: `export const dynamic = 'force-dynamic'`.
- `metadata` com `title` em pt-BR.
- Nomes em inglês: app, pacote e pasta nova (`apps/agent`, `packages/integrations`); kebab-case no monorepo, snake_case em pacote Python. Funções, textos de tela e regras de negócio seguem em pt-BR. Rotas (URL) seguem em pt-BR, como as existentes.

## Visual

- Design system FrotAI = shadcn/ui em `@frota/ui`. Cores só por token: `bg-primary`
  (índigo), `text-ink`, `text-muted-foreground`, `bg-background`, `bg-card border-border`
  (cartão), `bg-sidebar`, estados `ok`/`atencao`/`critico`/`info`, gráficos `var(--chart-N)`.
- Cartão: `Card` + `CardHeader`/`CardTitle`/`CardContent`. Botão: `Button` (`default` com
  gradiente, `outline`, `secondary`, `ghost`) ou `buttonVariants()` em link. Selo: `Badge`.
- Painel: `KpiCard`, `ChartCard` + `GraficoBarras`/`GraficoLinha`/`GraficoArea`/`GraficoDonut`
  (sobre `ChartContainer`), `FiltroBar`, `PaginaCabecalho`. Exemplo em `/painel`.
- `/campo` (condutor no celular): uma coluna, `w-full`, alvo `min-h-11` (≥ 44 px, R9), poucos
  campos por tela, linguagem simples.
- Gestão (desktop): tabela com filtro por filial, departamento e período; mostre origem e
  atualidade do dado ("Prime · há 2 h").

## Dados na tela

- CPF/CNH com `mascararCpf`/`mascararCnh` de `@frota/domain`; sem máscara só se
  `can(user, 'dados_pessoais:ler')`.
- Rota e posição só com `telemetria:ler` (R6). A checagem é no servidor, não só escondendo o
  botão.
- Na demo, dado simulado aparece marcado como simulado.
- Alerta ou sugestão automática tem ação de confirmar ou descartar por pessoa autorizada
  (R10).

## Verificar

```bash
pnpm --filter @frota/web test && pnpm --filter @frota/ui test
pnpm --filter @frota/web build    # pega erro de Server/Client Component
```

Primeiro uso de `@frota/domain` (ou outro pacote interno) no web: adicione em
`apps/web/package.json` e em `transpilePackages` no `next.config.ts`.
