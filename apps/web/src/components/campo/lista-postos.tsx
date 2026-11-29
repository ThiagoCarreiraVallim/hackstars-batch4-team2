// Aba Postos do /campo: postos recomendados (os 3 mais baratos da cidade da filial) e as
// regras de abastecimento do veículo. Componentes de servidor; só a distância roda no cliente.
import {
  AvisoSimulado,
  Badge,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  buttonVariants,
  cn,
} from '@frota/ui';
import { MapPinIcon, NavigationIcon, ShieldCheckIcon } from 'lucide-react';
import type { RegraCampo } from '@/lib/campo/api';
import { textoRegra } from '@/lib/campo/abastecimentos';
import type { Carga } from '@/lib/campo/carga';
import {
  BUSCA_POSTOS_PERTO,
  NOMES_COMBUSTIVEL,
  ROTULOS_PRODUTO,
  enderecoDoPosto,
  textoComparacao,
  urlRota,
  type PostoRecomendado,
  type Recomendacao,
} from '@/lib/campo/postos';
import { formatarDataHora, formatarMoeda } from '@/lib/formatar';
import { DistanciaPosto } from './distancia-posto';
import { Alerta, ErroCard } from './estados';

function LinhaPosto({
  item,
  rotuloProduto,
  primeiro,
}: {
  item: PostoRecomendado;
  rotuloProduto: string;
  primeiro: boolean;
}) {
  const { posto } = item;
  const endereco = enderecoDoPosto(posto);
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 font-semibold break-words text-ink">{posto.nome}</p>
          <Badge variant={primeiro ? 'ok' : 'info'}>{primeiro ? 'Melhor escolha' : 'Boa'}</Badge>
          {posto.simulado && <AvisoSimulado texto="simulado" />}
        </div>
        {endereco && <p className="text-sm break-words text-muted-foreground">{endereco}</p>}
        <p className="text-sm text-ink tabular-nums">
          <span className="text-base font-bold">{formatarMoeda(item.preco)}</span> o litro ·{' '}
          {rotuloProduto}
        </p>
        <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground tabular-nums">
          <span>atualizado {formatarDataHora(item.atualizadoEm)}</span>
          <DistanciaPosto latitude={posto.latitude} longitude={posto.longitude} />
        </p>
      </div>
      <a
        href={urlRota(posto)}
        target="_blank"
        rel="noopener"
        aria-label={`Abrir ${posto.nome} no Google Maps`}
        className={cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'size-11 shrink-0')}
      >
        <NavigationIcon aria-hidden="true" />
      </a>
    </li>
  );
}

export function CardPostos({
  carga,
  cidade,
}: {
  carga: Carga<Recomendacao>;
  cidade: string | null;
}) {
  const onde = cidade ?? 'sua cidade';
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Postos recomendados</CardTitle>
        {carga.ok && carga.dado.postos.length > 0 && (
          <CardDescription>
            Mais baratos em {onde} · {ROTULOS_PRODUTO[carga.dado.produto]}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!carga.ok ? (
          <ErroCard secao="os postos recomendados" proibido={carga.proibido} />
        ) : (
          <>
            {carga.dado.comparacao && (
              <Alerta tom={carga.dado.comparacao.vence === 'etanol' ? 'ok' : 'info'}>
                {textoComparacao(carga.dado.comparacao)}
              </Alerta>
            )}
            {carga.dado.postos.length === 0 ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-muted-foreground">
                  Nenhum posto com preço para {NOMES_COMBUSTIVEL[carga.dado.combustivel]} em {onde}.
                </p>
                <a
                  href={BUSCA_POSTOS_PERTO}
                  target="_blank"
                  rel="noopener"
                  className={buttonVariants({ variant: 'outline' })}
                >
                  <MapPinIcon aria-hidden="true" />
                  Ver postos perto de mim
                </a>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {carga.dado.postos.map((item, i) => (
                  <LinhaPosto
                    key={item.posto.id}
                    item={item}
                    rotuloProduto={ROTULOS_PRODUTO[carga.dado.produto]}
                    primeiro={i === 0}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
      <CardFooter>
        <p className="text-xs text-muted-foreground">Preços informados pelos postos ao Prime.</p>
      </CardFooter>
    </Card>
  );
}

export function CardRegras({
  carga,
  veiculo,
}: {
  carga: Carga<RegraCampo | null>;
  veiculo: { modelo: string; capacidadeTanqueL: number | null };
}) {
  return (
    <Card className="min-w-0 border-dashed border-ia">
      <CardHeader>
        <CardTitle>Regras do posto</CardTitle>
        <CardAction>
          <Badge variant="ia">
            <ShieldCheckIcon aria-hidden="true" />
            Regra do sistema
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {!carga.ok ? (
          <ErroCard secao="as regras do posto" proibido={carga.proibido} />
        ) : carga.dado === null ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma regra de abastecimento cadastrada.
          </p>
        ) : (
          <>
            <p className="text-sm break-words text-ink tabular-nums">
              {textoRegra(carga.dado, veiculo)}
            </p>
            {carga.dado.simulado && <AvisoSimulado />}
          </>
        )}
      </CardContent>
    </Card>
  );
}
