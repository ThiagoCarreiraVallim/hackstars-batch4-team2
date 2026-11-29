// Ficha da pessoa (cadastro único): telefones, documentos e veículos. Os dados chegam da API
// já mascarados sem `dados_pessoais:ler`; a tela só mostra (R1). Estados: carregando, não
// encontrada, erro e sem permissão.
import {
  Badge,
  EstadoVazio,
  PaginaCabecalho,
  Secao,
  Skeleton,
  buttonVariants,
  cn,
} from '@frota/ui';
import Link from 'next/link';
import { formatarData, formatarPlaca } from '@/lib/formatar';
import type { FichaPessoa as Ficha } from '@/lib/operacao-api/api';
import { rotuloPapel, seloCnh, type CargaFicha } from '@/lib/operacao-api/pessoa';

const dia = (iso: string) => formatarData(new Date(`${iso}T12:00:00Z`));

export function FichaPessoa({
  ficha: p,
  podeRevelar,
  hrefRevelar,
  hrefOcultar,
}: {
  ficha: Ficha;
  /** A sessão tem `dados_pessoais:ler` (o botão só aparece para ela). */
  podeRevelar: boolean;
  hrefRevelar: string;
  hrefOcultar: string;
}) {
  const cnh = seloCnh(p.alertaCnh);
  const subtitulo = [rotuloPapel(p.papel), p.cargo, p.filial, p.departamento]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <PaginaCabecalho
        titulo={p.nome}
        subtitulo={`${subtitulo} · cadastro único (o telefone é a chave de entrada no WhatsApp e no ERP)`}
        acoes={
          podeRevelar ? (
            <Link
              href={p.dadosVisiveis ? hrefOcultar : hrefRevelar}
              className={buttonVariants({ variant: 'outline' })}
              prefetch={false}
            >
              {p.dadosVisiveis ? 'Ocultar dados pessoais' : 'Ver dados pessoais'}
            </Link>
          ) : undefined
        }
      />
      {(!p.ativo || p.cadastroBloqueado) && (
        <p role="status" className="rounded-lg bg-critico-suave p-3 text-sm text-critico">
          {p.ativo ? 'Cadastro bloqueado.' : 'Cadastro inativo.'}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Secao aria-labelledby="telefones-titulo" className="flex flex-col gap-3">
          <h2 id="telefones-titulo" className="text-lg font-bold text-ink">
            Telefones ({p.telefones.length})
          </h2>
          {p.telefones.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum telefone cadastrado.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {p.telefones.map((t) => (
                <li key={t.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
                  <span className="flex flex-col">
                    <span className="font-semibold text-ink tabular-nums">{t.numero}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.verificado ? 'Verificado' : 'Não verificado'}
                    </span>
                  </span>
                  {t.principal && <Badge variant="ok">Principal</Badge>}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            O principal recebe os avisos. Qualquer número da lista entra no WhatsApp e no ERP.
            {!p.dadosVisiveis && ' Números mascarados (LGPD).'}
          </p>
        </Secao>
        <Secao aria-labelledby="documentos-titulo" className="flex flex-col gap-3">
          <h2 id="documentos-titulo" className="text-lg font-bold text-ink">
            Documentos
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">CPF</dt>
              <dd className="font-semibold tabular-nums">{p.cpf ?? 'sem CPF'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">CNH</dt>
              <dd className="font-semibold tabular-nums">{p.cnh ?? 'sem CNH'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Validade da CNH</dt>
              <dd className="flex flex-col items-start gap-1 font-semibold">
                {p.cnhValidade ? dia(p.cnhValidade) : 'não informada'}
                <Badge variant={cnh.variante}>{cnh.texto}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Com o veículo agora</dt>
              <dd className="font-semibold">
                {p.posseAtual ? (
                  <Link
                    href={`/veiculos/${p.posseAtual.veiculoId}`}
                    className="text-primary hover:underline"
                  >
                    {formatarPlaca(p.posseAtual.placa)}
                  </Link>
                ) : (
                  'nenhum'
                )}
              </dd>
            </div>
          </dl>
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Veículos vinculados</span>
            {p.veiculos.length === 0 ? (
              <span className="font-semibold">nenhum</span>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {p.veiculos.map((v) => (
                  <li key={v.id}>
                    <Link
                      href={`/veiculos/${v.id}`}
                      className={cn(buttonVariants({ variant: 'outline' }), 'gap-2')}
                    >
                      {formatarPlaca(v.placa)}
                      {v.principal && <Badge variant="info">principal</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Secao>
      </div>
    </>
  );
}

/** Estados sem ficha: não encontrada (ou fora da área), sem permissão e erro da API. */
export function FichaPessoaIndisponivel({
  carga,
  hrefTentar,
}: {
  carga: Extract<CargaFicha, { ok: false }>;
  hrefTentar: string;
}) {
  if (carga.motivo === 'nao_encontrada') {
    return (
      <EstadoVazio
        titulo="Pessoa não encontrada"
        descricao="O cadastro não existe ou está fora da sua área."
      />
    );
  }
  if (carga.motivo === 'proibido') {
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê fichas de pessoas." />;
  }
  return (
    <EstadoVazio
      titulo="Não foi possível carregar a ficha"
      descricao={carga.mensagem}
      acao={
        <Link href={hrefTentar} className={buttonVariants({ variant: 'outline' })}>
          Tentar de novo
        </Link>
      }
    />
  );
}

export function FichaPessoaCarregando() {
  return (
    <div aria-busy="true" aria-label="Carregando a ficha da pessoa" className="flex flex-col gap-4">
      <Skeleton className="h-9 w-64" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    </div>
  );
}
