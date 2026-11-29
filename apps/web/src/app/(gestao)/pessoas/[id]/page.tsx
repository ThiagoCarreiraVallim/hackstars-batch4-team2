import { can } from '@frota/auth';
import {
  AvisoSimulado,
  Secao,
  EstadoVazio,
  PaginaCabecalho,
  StatusBadge,
  buttonVariants,
  cn,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { obterPessoa } from '@/lib/dados';
import { formatarData, formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Ficha da pessoa' };
export const dynamic = 'force-dynamic';

export default async function PessoaPage({ params }: { params: Promise<{ id: string }> }) {
  const { sessao, permitido } = await exigirEscopo('veiculos:ler');
  if (!permitido) return <EstadoVazio titulo="Sem permissão" />;
  const { id } = await params;
  const p = await obterPessoa(id, { verDadosPessoais: can(sessao, 'dados_pessoais:ler') });
  if (!p) return <EstadoVazio titulo="Pessoa não encontrada" />;

  return (
    <>
      <PaginaCabecalho
        titulo={p.nome}
        subtitulo={`${p.papel}${p.filial ? ` · ${p.filial}` : ''} · cadastro único (telefone é a chave de entrada no WhatsApp e no ERP)`}
        acoes={<AvisoSimulado />}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Secao aria-labelledby="telefones-titulo" className="flex flex-col gap-3">
          <h2 id="telefones-titulo" className="text-lg font-bold text-ink">
            Telefones ({p.telefones.length})
          </h2>
          <ul className="flex flex-col divide-y divide-border">
            {p.telefones.map((t) => (
              <li
                key={t.numero + t.rotulo}
                className="flex min-h-11 items-center justify-between gap-3 py-2"
              >
                <span className="flex flex-col">
                  <span className="font-semibold text-ink tabular-nums">{t.numero}</span>
                  <span className="text-xs text-muted-foreground">
                    {t.rotulo}
                    {t.whatsapp ? ' · WhatsApp' : ''}
                  </span>
                </span>
                {t.principal && <StatusBadge tom="sucesso">Principal</StatusBadge>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            O principal recebe os avisos. Qualquer número da lista entra no WhatsApp e no ERP.
            {!p.dadosVisiveis && ' Números mascarados: seu perfil não vê dados pessoais.'}
          </p>
        </Secao>
        <Secao aria-labelledby="documentos-titulo" className="flex flex-col gap-3">
          <h2 id="documentos-titulo" className="text-lg font-bold text-ink">
            Documentos
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">CPF</dt>
              <dd className="font-semibold tabular-nums">{p.cpf}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">CNH</dt>
              <dd className="font-semibold tabular-nums">{p.cnh}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Validade da CNH</dt>
              <dd className="font-semibold">
                {p.cnhValidade ? formatarData(p.cnhValidade) : 'não informada'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Veículo atual</dt>
              <dd className="font-semibold">
                {p.veiculoAtual ? (
                  <Link
                    href={`/veiculos/${p.veiculoAtual}`}
                    className="text-primary hover:underline"
                  >
                    {formatarPlaca(p.veiculoAtual)}
                  </Link>
                ) : (
                  'nenhum'
                )}
              </dd>
            </div>
          </dl>
          {p.veiculoAtual && (
            <Link
              href={`/veiculos/${p.veiculoAtual}`}
              className={cn(buttonVariants({ variant: 'outline' }), 'mt-auto self-start')}
            >
              Abrir ficha do veículo
            </Link>
          )}
        </Secao>
      </div>
    </>
  );
}
