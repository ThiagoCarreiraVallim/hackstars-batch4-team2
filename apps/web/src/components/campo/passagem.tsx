// Tela do "peguei / devolvi / passar" (M5): escolha do modo, com quem o veículo está e o
// formulário. Os dados vêm da API (posse aberta e vinculados do veículo da sessão).
import { Card, CardContent, cx } from '@frota/ui';
import Link from 'next/link';
import { formatarDataCurta, formatarPlaca } from '@/lib/formatar';
import {
  MODOS_PASSAGEM,
  ROTULOS_MODO,
  avisoPassagem,
  hrefModo,
  type DadosPassagem,
  type ModoPassagem,
} from '@/lib/campo/passagem';
import { Alerta } from './estados';
import { FormPassagem } from './form-passagem';

export function TelaPassagem({
  modo,
  dados,
  chave,
  meuNome,
}: {
  modo: ModoPassagem;
  dados: DadosPassagem;
  chave: string;
  meuNome: string;
}) {
  const { veiculo, posse } = dados;
  const aviso = avisoPassagem(modo, posse);
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Veículo · {formatarPlaca(veiculo.placa)}</h1>

      <nav aria-label="O que você fez" className="grid grid-cols-3 gap-2">
        {MODOS_PASSAGEM.map((m) => (
          <Link
            key={m}
            href={hrefModo(m)}
            aria-current={m === modo ? 'page' : undefined}
            className={cx(
              'flex min-h-14 flex-col items-center justify-center rounded-lg px-1 text-center text-xs font-semibold',
              m === modo
                ? 'border-2 border-primary bg-primary-suave text-ink'
                : 'border border-border bg-card text-muted-foreground',
            )}
          >
            {ROTULOS_MODO[m].rotulo}
          </Link>
        ))}
      </nav>

      <Card className="py-4">
        <CardContent className="flex items-center justify-between gap-3 px-4">
          <div className="flex flex-col">
            <strong className="text-ink">{formatarPlaca(veiculo.placa)}</strong>
            <span className="text-xs text-muted-foreground">{veiculo.descricao}</span>
          </div>
          <div className="flex flex-col text-right text-xs">
            <span className="text-muted-foreground">Com quem está</span>
            <strong>
              {posse
                ? `${posse.comVoce ? 'Você' : posse.condutorNome} · desde ${formatarDataCurta(new Date(posse.inicio))}`
                : 'ninguém (no pátio)'}
            </strong>
          </div>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">{ROTULOS_MODO[modo].sub}.</p>
      {aviso && <Alerta tom="atencao">{aviso}</Alerta>}

      <FormPassagem key={modo} modo={modo} dados={dados} chave={chave} meuNome={meuNome} />
    </>
  );
}
