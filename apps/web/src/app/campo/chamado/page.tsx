import { Secao, EstadoVazio, StatusBadge, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChamadoCampoForm } from '@/components/chamado-campo-form';
import { acaoAbrirChamado } from '@/lib/acoes-campo';
import {
  CATEGORIAS_CAMPO,
  STATUS_CHAMADO,
  listarChamados,
  obterChamadoCampo,
  obterInicioCampo,
  textoPrioridade,
} from '@/lib/dados';
import { formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Abrir chamado' };
export const dynamic = 'force-dynamic';

export default async function ChamadoCampoPage({
  searchParams,
}: {
  searchParams: Promise<{ aberto?: string }>;
}) {
  const { permitido } = await exigirEscopo('chamados:criar');
  if (!permitido) return <EstadoVazio titulo="Sem permissão para abrir chamados" />;
  const { aberto } = await searchParams;
  const [inicio, confirmado] = await Promise.all([
    obterInicioCampo(),
    aberto ? obterChamadoCampo(Number(aberto)) : null,
  ]);
  const placa = inicio.veiculo.placa.replace('-', '');
  const meus = (await listarChamados()).filter((c) => c.placa === placa);

  return (
    <>
      <h1 className="text-xl font-bold text-ink">Abrir chamado</h1>
      {confirmado ? (
        <section role="status" className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-2 pt-4 text-center">
            <span
              aria-hidden="true"
              className="flex size-18 items-center justify-center rounded-full bg-sucesso-suave text-3xl font-bold text-sucesso"
            >
              ✓
            </span>
            <h2 className="text-2xl font-extrabold text-ink">Chamado {confirmado.codigo} aberto</h2>
            <p className="text-[15px] text-foreground">
              A gestão de frota responde em até {confirmado.categoria.prazo}. Você recebe a resposta
              também no WhatsApp.
            </p>
          </div>
          <Secao className="flex flex-col gap-2 p-4 text-sm">
            {[
              ['Categoria', confirmado.categoria.rotulo],
              ['Veículo', formatarPlaca(confirmado.placa)],
              ['Responsável', confirmado.responsavel],
              ['Aviso das respostas', confirmado.avisoRespostas],
              [
                'Anexos',
                [confirmado.foto && 'foto', confirmado.audio && 'áudio']
                  .filter(Boolean)
                  .join(' e ') || 'nenhum',
              ],
              ['Local', confirmado.gps === 'ok' ? 'GPS gravado' : 'sem GPS'],
            ].map(([rotulo, valor]) => (
              <div key={rotulo} className="flex justify-between gap-3">
                <span className="text-muted-foreground">{rotulo}</span>
                <strong className="text-right text-ink">{valor}</strong>
              </div>
            ))}
          </Secao>
          <Link href="/campo" className={cn(buttonVariants(), 'min-h-13 w-full text-base')}>
            Voltar ao início
          </Link>
          <Link
            href="/campo/chamado"
            className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
          >
            Abrir outro chamado
          </Link>
        </section>
      ) : (
        <ChamadoCampoForm
          acao={acaoAbrirChamado}
          categorias={CATEGORIAS_CAMPO.map((c) => ({
            id: c.id,
            rotulo: c.rotulo,
            prioridade: textoPrioridade(c),
          }))}
          veiculo={{
            placa,
            placaTexto: inicio.veiculo.placa,
            filial: inicio.condutor.filial,
          }}
        />
      )}
      <Secao className="p-4">
        <h2 className="mb-2 font-bold text-ink">Seus chamados</h2>
        <ul className="flex flex-col divide-y divide-border">
          {meus.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span>
                #{c.numero} · {c.titulo}
                <span className="block text-xs text-muted-foreground">
                  {c.placa && formatarPlaca(c.placa)} · {c.categoria}
                </span>
              </span>
              <StatusBadge tom={STATUS_CHAMADO[c.status].tom}>
                {STATUS_CHAMADO[c.status].rotulo}
              </StatusBadge>
            </li>
          ))}
        </ul>
      </Secao>
    </>
  );
}
