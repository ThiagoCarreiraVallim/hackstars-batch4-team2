import Link from 'next/link';

const MODULOS = [
  {
    href: '/conta',
    titulo: 'Minha conta',
    texto: 'Entre com o Logto e veja seus perfis e permissões.',
  },
  {
    href: '/campo',
    titulo: 'Campo (PWA)',
    texto: 'Checklist semanal e chamados pelo celular. Em construção (F03, F08).',
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12">
      <header className="flex flex-col gap-3">
        <span className="w-fit rounded-full bg-accent px-3 py-1 text-xs font-semibold text-ink">
          HackaLucas · Amazônia Máquinas
        </span>
        <h1 className="text-4xl font-bold tracking-tight text-ink">Gestão de frota</h1>
        <p className="max-w-2xl text-lg text-muted">
          Uma frota, uma visão, decisões no tempo certo. 130 veículos em 20 filiais de Mato Grosso,
          próprios e locados (Localiza, Transamérica).
        </p>
      </header>

      <nav className="grid gap-4 sm:grid-cols-2">
        {MODULOS.map((modulo) => (
          <Link
            key={modulo.href}
            href={modulo.href}
            className="flex min-h-11 flex-col gap-1 rounded-xl border border-border bg-white p-5 transition hover:border-primary"
          >
            <span className="font-semibold text-primary">{modulo.titulo} →</span>
            <span className="text-sm text-muted">{modulo.texto}</span>
          </Link>
        ))}
      </nav>

      <footer className="text-sm text-muted">Os dados desta demonstração são simulados.</footer>
    </main>
  );
}
