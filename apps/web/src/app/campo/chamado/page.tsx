import { Card, SelectField, StatusBadge, TextAreaField, buttonClassName } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { STATUS_CHAMADO, listarChamados } from '@/lib/dados';
import { formatarPlaca } from '@/lib/formatar';

export const metadata: Metadata = { title: 'Chamado' };

export default async function ChamadoCampoPage({
  searchParams,
}: {
  searchParams: Promise<{ enviado?: string }>;
}) {
  const { enviado } = await searchParams;
  const meus = (await listarChamados()).filter((c) => c.placa === 'QBX4F21');

  return (
    <>
      <h1 className="text-xl font-bold text-ink">Abrir chamado</h1>
      {enviado ? (
        <Card className="flex flex-col gap-2 p-4" role="status">
          <StatusBadge tom="sucesso">Chamado #321 aberto</StatusBadge>
          <p className="text-sm">
            A gestão da frota recebeu. Você acompanha por aqui e pelo WhatsApp.
          </p>
          <Link href="/campo" className={buttonClassName('primary', 'w-full')}>
            Voltar ao início
          </Link>
        </Card>
      ) : (
        <Card className="p-4">
          <form action="/campo/chamado" method="get" className="flex flex-col gap-4">
            <input type="hidden" name="enviado" value="1" />
            <p className="text-sm text-muted">
              Veículo: <strong className="text-ink">QBX-4F21</strong> (pelo QR)
            </p>
            <SelectField
              id="categoria"
              name="categoria"
              rotulo="O que aconteceu?"
              opcoes={[
                { valor: 'luz', rotulo: 'Luz acesa no painel' },
                { valor: 'pneu', rotulo: 'Pneu' },
                { valor: 'barulho', rotulo: 'Barulho ou vibração' },
                { valor: 'batida', rotulo: 'Batida ou dano' },
                { valor: 'outro', rotulo: 'Outro' },
              ]}
            />
            <SelectField
              id="urgencia"
              name="urgencia"
              rotulo="Dá para rodar?"
              opcoes={[
                { valor: 'sim', rotulo: 'Sim, dá para rodar' },
                { valor: 'nao', rotulo: 'Não, estou parado' },
              ]}
            />
            <TextAreaField
              id="descricao"
              name="descricao"
              rotulo="Conte em poucas palavras"
              ajuda="Pode mandar áudio pelo WhatsApp também."
            />
            <button type="button" className={buttonClassName('ghost', 'w-full')}>
              Adicionar foto
            </button>
            <button
              type="submit"
              className={buttonClassName('accent', 'min-h-14 w-full text-base')}
            >
              Enviar chamado
            </button>
          </form>
        </Card>
      )}
      <Card className="p-4">
        <h2 className="mb-2 font-bold text-ink">Seus chamados</h2>
        <ul className="flex flex-col divide-y divide-border">
          {meus.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span>
                #{c.numero} · {c.categoria}
                <span className="block text-xs text-muted">
                  {c.placa && formatarPlaca(c.placa)}
                </span>
              </span>
              <StatusBadge tom={STATUS_CHAMADO[c.status].tom}>
                {STATUS_CHAMADO[c.status].rotulo}
              </StatusBadge>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
