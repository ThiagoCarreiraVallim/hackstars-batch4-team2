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
- Teste de componente sem DOM: `renderToStaticMarkup` (veja `packages/ui/src/dashboard/kpi-card.test.tsx`).

## Design system (FrotAI · shadcn/ui)

- Use componentes shadcn de `@frota/ui` (`Button`, `Card*`, `Badge`, `Table*`, `Select*`,
  `Dialog`, `Sheet`, `Sidebar*`, `toast` do `sonner`…). Código gerado fica em
  `packages/ui/src/components/ui` (`packages/ui/components.json`); componente novo do shadcn:
  `pnpm dlx shadcn@latest add <nome>` dentro de `packages/ui`, troque `@/` por import relativo
  e exporte no `src/index.ts`.
- Painel: `KpiCard`, `ChartCard`, `FiltroBar`, `PaginaCabecalho`, `EstadoVazio`.
  Gráficos com `ChartContainer` (recharts) pelos wrappers `GraficoBarras`,
  `GraficoBarrasHorizontais`, `GraficoLinha`, `GraficoArea`, `GraficoDonut`, `GraficoPizza`,
  `GraficoRadar` e `GraficoRadial` (props serializáveis: `formato="moeda"`, nunca função).
  Exemplo vivo em `/painel`. Os cartões do assistente escolhem o tipo por `visualEfetivo`
  (`@frota/domain`, #134) em `components/assistente/artefatos/grafico.tsx`, com o seletor de
  tipo no cartão; o widget do dashboard grava o tipo escolhido (`visual`).
- Tokens FrotAI (`packages/ui/src/theme.css`, variáveis do shadcn): `bg-primary` (índigo),
  `bg-(image:--gradiente-primario)`, `text-ink`, `text-muted-foreground`, `bg-card`,
  `border-border`, `bg-sidebar`, estados `ok`/`atencao`/`critico`/`info` (`Badge variant`),
  gráficos `var(--chart-1..6)` (Combustível, Manutenção, Locação, Etanol, Gasolina, Diesel).
  Nada de hex solto; `text-muted` agora é cor de fundo (use `text-muted-foreground`).
- Casca da gestão: `(gestao)/layout.tsx` com `AppSidebar` (trilho de ícones das 5 áreas +
  painel com os sub-itens) e `SiteHeader` (`components/shell`); o menu vem de `menuGestao`
  (`lib/navegacao.ts`, `secao` = área do trilho, com ícone).
- Empresa, unidade e setor são do filtro global do topo (`lib/filtro-global`, URL
  `?empresa=a,b&filial_id=&departamento=` + cookie restaurado no `proxy.ts`). Tela nova lê com
  `lerFiltroGlobal(busca)` ou `filtroGlobalDaPagina(busca)`; a `FiltroBar` da tela fica só com o
  que é dela (período, visão, cidade).
- Telas antigas ainda usam `Secao`/`SecaoCabecalho`, `AbasNav`, `DataTable`, `StatusBadge`;
  em tela nova prefira o shadcn direto.
- Alvo de toque ≥ 44 px (`Button` padrão já tem `h-11`; R9), formulários curtos, textos em
  pt-BR, números com `tabular-nums`.- CPF/CNH sempre com `mascararCpf`/`mascararCnh`; rotas e telemetria só com `telemetria:ler`
  (R6).
- Dado de integração mostra origem e atualidade ("Prime · há 2 h", F01).
- Sugestão automática (alerta, IA) só vale depois que uma pessoa autorizada confirma (R10).
- Dashboards (#107, `/dashboards`): cada widget usa o cartão do assistente
  (`components/assistente/artefatos`) com o dado de `GET /dashboards/:id/dados`. Grade de
  `react-grid-layout` (12 colunas, arrastar só no modo de edição do dono) e uma coluna abaixo
  de 768 px. Filtro global do topo + período da tela (`lib/dashboards/filtros.ts`). O botão
  "Fixar no painel" de cada cartão usa a chamada da ferramenta (`consultaDoCartao`).

Skill: `tela-design-system`.
