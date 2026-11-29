'use client';

// Formulário do "peguei / devolvi / passar" (M5). Uma tela só, alvo de toque ≥ 44 px; grava
// pela Server Action e mostra o resultado sem sair da página.
import { NIVEIS_COMBUSTIVEL } from '@frota/domain';
import { Badge, TextField, buttonVariants, cn, cx } from '@frota/ui';
import Link from 'next/link';
import { useActionState } from 'react';
import { acaoPassagem } from '@/lib/campo/acoes-passagem';
import {
  ROTULOS_COMBUSTIVEL,
  type DadosPassagem,
  type ModoPassagem,
  type ResultadoPassagem,
} from '@/lib/campo/passagem';

const INICIAL: ResultadoPassagem = { ok: null };

const OPCAO = cx(
  'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 text-sm font-semibold',
  'has-[:checked]:border-2 has-[:checked]:border-primary has-[:checked]:bg-primary-suave',
  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
);

function Erro({ texto }: { texto?: string }) {
  return texto ? <p className="text-xs font-semibold text-critico">{texto}</p> : null;
}

export function FormPassagem({
  modo,
  dados,
  chave,
  meuNome,
  acao = acaoPassagem,
}: {
  modo: ModoPassagem;
  dados: DadosPassagem;
  /** Idempotency-Key do registro (um por tela aberta). */
  chave: string;
  meuNome: string;
  acao?: typeof acaoPassagem;
}) {
  const [estado, enviar, pendente] = useActionState(acao, INICIAL);
  const erros = estado.erros ?? {};

  if (estado.ok) {
    return (
      <section role="status" className="flex flex-col items-center gap-3 py-4 text-center">
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-full bg-sucesso text-2xl text-white"
        >
          ✓
        </span>
        <p className="text-lg font-bold text-ink">{estado.mensagem}</p>
        <Link href="/campo" className={cn(buttonVariants(), 'min-h-14 w-full')}>
          Voltar ao início
        </Link>
      </section>
    );
  }

  return (
    <form action={enviar} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="modo" value={modo} />
      <input type="hidden" name="chave" value={chave} />

      {modo === 'passar' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-lg font-bold text-ink">Quem vai receber o veículo?</legend>
          {dados.candidatos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Ninguém mais está vinculado a este veículo. Peça à gestão de frota para vincular.
            </p>
          ) : (
            dados.candidatos.map((c) => (
              <label
                key={c.id}
                className={cx(
                  'flex min-h-14 items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2',
                  'has-[:checked]:border-2 has-[:checked]:border-primary has-[:checked]:bg-primary-suave',
                  c.podeReceber ? 'cursor-pointer' : 'opacity-70',
                )}
              >
                <span className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="para"
                    value={c.id}
                    disabled={!c.podeReceber}
                    className="size-5 accent-primary"
                  />
                  <span className="flex flex-col">
                    <span className="font-semibold">{c.nome}</span>
                    <span className="text-xs text-muted-foreground">CNH {c.validade}</span>
                  </span>
                </span>
                <Badge variant={c.tom}>{c.selo}</Badge>
              </label>
            ))
          )}
          <Erro texto={erros.para} />
        </fieldset>
      )}

      <TextField
        id="passagem-km"
        name="km"
        rotulo="Hodômetro (km)"
        inputMode="numeric"
        defaultValue={String(dados.veiculo.kmAtual)}
        ajuda={`Último registrado: ${dados.veiculo.kmAtual.toLocaleString('pt-BR')} km`}
        erro={erros.km}
        required
      />

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold">Combustível no tanque</legend>
        <div className="grid grid-cols-5 gap-2">
          {NIVEIS_COMBUSTIVEL.map((n) => (
            <label key={n} className={OPCAO}>
              <input type="radio" name="combustivel" value={n} className="sr-only" />
              {ROTULOS_COMBUSTIVEL[n]}
            </label>
          ))}
        </div>
        <Erro texto={erros.combustivel} />
      </fieldset>

      {modo === 'peguei' && (
        <>
          <TextField
            id="passagem-itinerario"
            name="itinerario"
            rotulo="Para onde vai?"
            placeholder="Ex.: Sinop → Sorriso"
            erro={erros.itinerario}
            required
          />
          <TextField
            id="passagem-finalidade"
            name="finalidade"
            rotulo="Para quê?"
            placeholder="Ex.: visita a cliente"
            erro={erros.finalidade}
            required
          />
        </>
      )}

      {modo === 'devolvi' && (
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" name="declaracao" className="mt-0.5 size-5 accent-primary" />
          <span>
            Devolvi o veículo nas mesmas condições da vistoria.
            <Erro texto={erros.declaracao} />
          </span>
        </label>
      )}

      {modo === 'passar' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Os dois confirmam neste celular</legend>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="confirmaEntrega"
              className="mt-0.5 size-5 accent-primary"
            />
            <span>
              Eu, {meuNome}, entrego o veículo agora.
              <Erro texto={erros.confirmaEntrega} />
            </span>
          </label>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" name="confirmaRecebe" className="mt-0.5 size-5 accent-primary" />
            <span>
              Quem recebe confere o veículo e confirma que está com ele.
              <Erro texto={erros.confirmaRecebe} />
            </span>
          </label>
        </fieldset>
      )}

      <p className="text-xs text-muted-foreground">
        Viu algum dano novo?{' '}
        <Link href="/campo/chamado" className="font-semibold text-primary underline">
          Abra um chamado com foto
        </Link>{' '}
        antes de continuar.
      </p>

      {estado.ok === false && (
        <p
          role="alert"
          className="rounded-lg bg-critico-suave p-3 text-sm font-semibold text-critico"
        >
          {estado.mensagem}
        </p>
      )}

      <button
        type="submit"
        disabled={pendente}
        className={cn(buttonVariants(), 'min-h-14 w-full text-base disabled:opacity-60')}
      >
        {pendente ? 'Registrando…' : 'Confirmar'}
      </button>
    </form>
  );
}
