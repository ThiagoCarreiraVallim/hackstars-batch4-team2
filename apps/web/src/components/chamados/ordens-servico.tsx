// Aba "Ordens de serviço" da tela de chamados: lista da API (/ordens-servico, já no escopo C4
// da sessão) e cadastro manual de OS. Estados: carregando, vazio, erro e sem permissão.
import { ORDEM_SERVICO_TIPOS, PRIORIDADES } from '@frota/domain';
import {
  Badge,
  DataTable,
  EstadoVazio,
  Secao,
  SecaoCabecalho,
  SelectField,
  Skeleton,
  TextAreaField,
  TextField,
} from '@frota/ui';
import Link from 'next/link';
import { FormAcao } from '@/components/form-acao';
import { formatarData, formatarMoeda, formatarPlaca } from '@/lib/formatar';
import type { OrdemServico } from '@/lib/operacao-api/api';
import { acaoCadastrarOs } from '@/lib/operacao-api/acoes';
import {
  PRIORIDADE_OS_ROTULOS,
  SITUACAO_OS,
  TIPO_OS_ROTULOS,
  type CargaOrdens,
} from '@/lib/operacao-api/ordens-servico';
import { ErroChamados } from './erro-chamados';

const ROTULOS_OS = {
  placa: 'Placa',
  tipo: 'Tipo',
  prioridade: 'Prioridade',
  titulo: 'Serviço',
  descricao: 'Detalhes',
  prestador: 'Prestador',
  valorPrevisto: 'Valor previsto',
  km: 'Hodômetro',
  prazo: 'Prazo',
};

/** "2026-12-01" → "01/12/2026" (meio-dia UTC: o dia não muda no fuso de Cuiabá). */
const dia = (iso: string) => formatarData(new Date(`${iso}T12:00:00Z`));

function TabelaOrdens({ ordens }: { ordens: OrdemServico[] }) {
  return (
    <DataTable<OrdemServico>
      legenda="Ordens de serviço"
      linhas={ordens}
      chaveLinha={(o) => o.id}
      vazio="Nenhuma OS cadastrada."
      colunas={[
        {
          chave: 'os',
          titulo: 'OS',
          render: (o) => (
            <span className="flex flex-col">
              <strong className="tabular-nums">{o.codigo}</strong>
              <span className="text-xs text-muted-foreground">
                {formatarData(new Date(o.abertaEm))}
              </span>
            </span>
          ),
        },
        {
          chave: 'placa',
          titulo: 'Veículo',
          render: (o) =>
            o.placa ? (
              <Link
                href={`/veiculos/${o.placa}`}
                className="font-semibold text-primary hover:underline"
              >
                {formatarPlaca(o.placa)}
              </Link>
            ) : (
              '—'
            ),
        },
        {
          chave: 'servico',
          titulo: 'Serviço',
          render: (o) => (
            <span className="flex flex-col">
              <span className="font-semibold">{o.titulo}</span>
              <span className="text-xs text-muted-foreground">
                {TIPO_OS_ROTULOS[o.tipo]} · {o.prestador ?? 'sem prestador'}
                {o.chamadoProtocolo ? ` · chamado ${o.chamadoProtocolo}` : ''}
              </span>
            </span>
          ),
        },
        {
          chave: 'situacao',
          titulo: 'Situação',
          render: (o) => (
            <span className="flex flex-col items-start gap-1">
              <Badge variant={SITUACAO_OS[o.situacao].variante}>
                {SITUACAO_OS[o.situacao].rotulo}
              </Badge>
              {o.prazo && (
                <span className="text-xs text-muted-foreground">prazo {dia(o.prazo)}</span>
              )}
            </span>
          ),
        },
        {
          chave: 'valor',
          titulo: 'Valor',
          alinhar: 'direita',
          render: (o) => {
            const valor = o.valorFinal ?? o.valorPrevisto;
            return valor === null ? '—' : formatarMoeda(valor);
          },
        },
        { chave: 'por', titulo: 'Cadastrada por', render: (o) => o.criadoPor },
      ]}
    />
  );
}

function FormularioOs({ hoje }: { hoje: string }) {
  return (
    <section aria-labelledby="nova-os" className="rounded-xl bg-background p-4">
      <h3 id="nova-os" className="mb-3 font-bold text-ink">
        Cadastrar OS manualmente
      </h3>
      <FormAcao acao={acaoCadastrarOs} botao="Cadastrar OS" rotulos={ROTULOS_OS}>
        <div className="grid grid-cols-2 gap-3">
          <TextField id="os-placa" name="placa" rotulo="Placa" required autoComplete="off" />
          <SelectField
            id="os-tipo"
            name="tipo"
            rotulo="Tipo"
            defaultValue="manutencao"
            opcoes={ORDEM_SERVICO_TIPOS.map((t) => ({ valor: t, rotulo: TIPO_OS_ROTULOS[t] }))}
          />
        </div>
        <TextField id="os-titulo" name="titulo" rotulo="Serviço" required maxLength={200} />
        <TextAreaField id="os-descricao" name="descricao" rotulo="Detalhes (opcional)" rows={2} />
        <TextField id="os-prestador" name="prestador" rotulo="Prestador (opcional)" />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            id="os-prioridade"
            name="prioridade"
            rotulo="Prioridade"
            defaultValue="media"
            opcoes={PRIORIDADES.map((p) => ({ valor: p, rotulo: PRIORIDADE_OS_ROTULOS[p] }))}
          />
          <TextField
            id="os-valor"
            name="valorPrevisto"
            rotulo="Valor previsto (R$)"
            inputMode="decimal"
          />
          <TextField id="os-km" name="km" rotulo="Hodômetro (opcional)" inputMode="numeric" />
          <TextField id="os-prazo" name="prazo" rotulo="Prazo" type="date" min={hoje} />
        </div>
      </FormAcao>
    </section>
  );
}

export function OrdensServico({
  carga,
  podeOs,
  hoje,
}: {
  carga: CargaOrdens;
  podeOs: boolean;
  /** AAAA-MM-DD no fuso de Cuiabá (mínimo do prazo). */
  hoje: string;
}) {
  if (!carga.ok && carga.proibido) {
    return (
      <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê as ordens de serviço." />
    );
  }
  return (
    <Secao>
      <SecaoCabecalho
        titulo="Ordens de serviço"
        descricao="Cadastro manual pela gestão de frota. Cada OS liga o serviço ao veículo."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        {carga.ok ? (
          <TabelaOrdens ordens={carga.ordens} />
        ) : (
          <ErroChamados
            titulo="Não foi possível carregar as ordens de serviço."
            mensagem={carga.erro}
          />
        )}
        {podeOs ? (
          <FormularioOs hoje={hoje} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Seu perfil só consulta as ordens de serviço.
          </p>
        )}
      </div>
    </Secao>
  );
}

export function OrdensCarregando() {
  return (
    <div role="status" aria-label="Carregando ordens de serviço" className="flex flex-col gap-3">
      <Skeleton className="h-8 w-56" />
      {[0, 1, 2, 3].map((n) => (
        <Skeleton key={n} className="h-11 w-full" />
      ))}
      <span className="sr-only">Carregando ordens de serviço…</span>
    </div>
  );
}
