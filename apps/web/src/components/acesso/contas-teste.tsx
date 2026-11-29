// Caixa "Contas de teste" do /entrar (modo demonstração, #71). Cada botão abre o Logto pelo
// /login com o usuário `demo_<papel>` preenchido. A senha não aparece aqui: a pessoa digita a
// senha de demonstração no Logto. Só é renderizada com DEMO_ACESSO_RAPIDO=1 (quem decide é a
// página, no servidor).
import { Badge, buttonVariants, cn } from '@frota/ui';
import { destinoComHint } from '@/lib/acesso/entrar';
import { CONTAS_TESTE, type ContaTeste } from '@/lib/demo';

export function ContasTeste({ contas = CONTAS_TESTE }: { contas?: readonly ContaTeste[] }) {
  return (
    <section
      aria-labelledby="contas-teste-titulo"
      className="flex flex-col gap-3 rounded-xl border-2 border-dashed border-atencao/50 bg-atencao-suave/40 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="contas-teste-titulo" className="text-sm font-semibold text-ink">
          Contas de teste · entrar direto
        </h2>
        <Badge variant="atencao">teste</Badge>
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {contas.map((c) => (
          <li key={c.usuario}>
            <a
              href={destinoComHint(c.usuario)}
              className={cn(
                buttonVariants({ variant: 'outline' }),
                'h-auto min-h-11 w-full flex-col items-start gap-0 py-2 text-left',
              )}
            >
              <span className="font-semibold text-ink">{c.rotulo}</span>
              <span className="font-mono text-xs text-muted-foreground">{c.usuario}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Abre o login com o usuário preenchido. Digite a senha de demonstração.
      </p>
    </section>
  );
}
