// Passo 5: validação da IA (AWS Rekognition) por foto, com "Refazer foto" na recusada, e o
// card "Km do painel" quando a leitura diverge do digitado (R10: só vale se a pessoa confirmar).
import { Badge, Button, Card, CardContent, Skeleton } from '@frota/ui';
import { kmDivergente, type Validacao } from '@/lib/campo/checklist/validacao';

export interface ResultadoValidacaoProps {
  validacao: Validacao;
  rotulos: Record<string, string>;
  /** Tempo do polling acabou. */
  esgotado: boolean;
  kmDigitado: number;
  /** km já escolhido (esconde o card). */
  kmEscolhido: number | null;
  onRefazer?: (posicao: string) => void;
  onEscolherKm?: (km: number, fonte: 'ia' | 'condutor') => void;
}

const fmt = (n: number) => n.toLocaleString('pt-BR');

function Situacao({ s }: { s: Validacao['fotos'][number]['situacao'] }) {
  if (s === 'aprovada') return <Badge variant="ok">Aprovada</Badge>;
  if (s === 'alerta') return <Badge variant="atencao">Aprovada com alerta</Badge>;
  if (s === 'recusada') return <Badge variant="critico">Recusada</Badge>;
  return <Badge variant="neutro">Validando…</Badge>;
}

export function ResultadoValidacao({
  validacao,
  rotulos,
  esgotado,
  kmDigitado,
  kmEscolhido,
  onRefazer,
  onEscolherKm,
}: ResultadoValidacaoProps) {
  const lido = kmEscolhido == null ? kmDivergente(validacao.kmLido, kmDigitado) : null;
  const pendentes = validacao.fotos.some((f) => f.situacao === 'pendente');
  const nadaValidado = validacao.fotos.every((f) => f.situacao === 'pendente');
  return (
    <div className="flex flex-col gap-3">
      {lido != null && (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-ink">Km do painel</h2>
              <Badge variant="ia">Sugestão IA · revisar</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              A IA leu {fmt(lido)} km na foto do painel. Você digitou {fmt(kmDigitado)} km.
            </p>
            <div className="grid grid-cols-1 gap-2">
              <Button onClick={() => onEscolherKm?.(lido, 'ia')}>
                Usar {fmt(lido)} (lido pela IA)
              </Button>
              <Button variant="outline" onClick={() => onEscolherKm?.(kmDigitado, 'condutor')}>
                Manter {fmt(kmDigitado)}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="font-semibold text-ink">Validação das fotos</h2>
          <ul className="flex flex-col divide-y" aria-live="polite">
            {validacao.fotos.map((f) => (
              <li key={f.posicao} className="flex flex-col gap-1 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-ink">{rotulos[f.posicao] ?? f.posicao}</span>
                  <Situacao s={f.situacao} />
                </div>
                {f.situacao === 'pendente' && !esgotado && <Skeleton className="h-2 w-full" />}
                {f.motivo && f.situacao !== 'aprovada' && (
                  <p className="text-sm text-muted-foreground">{f.motivo}</p>
                )}
                {f.situacao === 'recusada' && onRefazer && (
                  <Button variant="outline" onClick={() => onRefazer(f.posicao)}>
                    Refazer foto
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {esgotado && pendentes && (
            <p className="text-sm text-muted-foreground">
              {nadaValidado ? 'Validação por IA ainda não disponível. ' : ''}A validação continua em
              segundo plano. Você pode sair desta tela.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
