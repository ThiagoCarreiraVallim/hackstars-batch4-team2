import { Card, SelectField, StatusBadge, buttonClassName, cx, type LinkComponent } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ModalQrVeiculo } from '@/components/modal-qr';
import { lerModalQr, urlInicio } from '@/lib/campo-inicio';
import { lerQrVeiculo, obterInicioCampo } from '@/lib/dados';
import { formatarKm } from '@/lib/formatar';

export const metadata: Metadata = { title: 'Início do condutor' };

type Busca = { demo?: string; emergencia?: string; qr?: string; placa?: string };

const NextLink = Link as LinkComponent;

export default async function CampoPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams;
  const cenario = busca.demo === 'bloqueio' ? 'bloqueio' : 'vespera';
  const d = await obterInicioCampo(cenario);
  const emergencia = d.bloqueado ? busca.emergencia : undefined;
  const base = urlInicio(cenario);
  const modal = lerModalQr(busca, d.veiculo.placa);
  const leitura = modal?.etapa === 'lido' ? await lerQrVeiculo(modal.placa) : null;

  return (
    <>
      {modal && (
        <ModalQrVeiculo
          modal={modal}
          leitura={leitura}
          ocultos={{ demo: cenario }}
          urls={{
            fechar: base,
            mirar: urlInicio(cenario, { qr: 'mirar' }),
            lido: urlInicio(cenario, { qr: 'lido' }),
            placa: urlInicio(cenario, { qr: 'placa' }),
            acao: '/campo',
          }}
          Link={NextLink}
        />
      )}
      <nav aria-label="Cenário da demonstração" className="flex items-center gap-2 text-sm">
        <span className="text-muted">Demo</span>
        {(['vespera', 'bloqueio'] as const).map((c) => (
          <Link
            key={c}
            href={`/campo?demo=${c}`}
            aria-current={c === cenario ? 'true' : undefined}
            className={cx(
              'inline-flex min-h-11 items-center rounded-full border px-3 font-semibold',
              c === cenario
                ? 'border-primary bg-primary text-white'
                : 'border-border bg-white text-muted',
            )}
          >
            {c === 'vespera' ? '26/11 véspera' : '28/11 bloqueio'}
          </Link>
        ))}
      </nav>

      <div>
        <h1 className="text-2xl font-bold text-ink">Olá, {d.condutor.primeiroNome}</h1>
        <p className="text-sm text-muted">
          {d.condutor.filial} · {d.condutor.departamento} · {d.dataTexto}
        </p>
      </div>

      <Card className="flex flex-col gap-3 p-4">
        <span className="text-sm font-semibold text-muted">Seu veículo nesta semana</span>
        <span className="text-2xl font-bold text-ink">{d.veiculo.placa}</span>
        <span className="text-sm text-muted">
          {d.veiculo.descricao} · {formatarKm(d.veiculo.km)}
        </span>
        <div
          className={cx(
            'flex flex-col gap-1 rounded-lg p-3',
            d.bloqueado ? 'bg-critico-suave' : 'bg-atencao-suave',
          )}
        >
          <StatusBadge tom={d.cartao.tom} className="bg-white">
            {d.cartao.selo}
          </StatusBadge>
          <span className={cx('font-bold', d.bloqueado ? 'text-critico' : 'text-atencao')}>
            {d.cartao.titulo}
          </span>
          <span className="text-sm text-foreground">{d.cartao.texto}</span>
        </div>
      </Card>

      <Link
        href={urlInicio(cenario, { qr: 'mirar' })}
        scroll={false}
        className={buttonClassName('accent', 'min-h-16 w-full flex-col gap-0 text-base')}
      >
        Escanear QR e fazer checklist
        <span className="text-xs font-normal">
          Adesivo na coluna da porta do motorista · 5 fotos · cerca de 2 min
        </span>
      </Link>

      {d.bloqueado && !emergencia && (
        <Link href={`${base}&emergencia=pedir`} className={buttonClassName('ghost', 'w-full')}>
          Longe da filial? Pedir liberação de emergência
        </Link>
      )}

      {emergencia === 'pedir' && (
        <Card className="flex flex-col gap-3 p-4">
          <h2 className="font-bold text-ink">Liberação de emergência</h2>
          <p className="text-sm text-muted">
            Para quando você está longe da filial e precisa abastecer agora. Vale para um
            abastecimento; o checklist continua pendente.
          </p>
          <form action="/campo" method="get" className="flex flex-col gap-3">
            <input type="hidden" name="demo" value="bloqueio" />
            <input type="hidden" name="emergencia" value="enviado" />
            <SelectField
              id="motivo"
              name="motivo"
              rotulo="Motivo"
              opcoes={[
                { valor: 'longe', rotulo: 'Em viagem, longe da filial' },
                { valor: 'cliente', rotulo: 'Atendimento urgente de cliente' },
                { valor: 'outro', rotulo: 'Outro motivo' },
              ]}
            />
            <SelectField
              id="litros"
              name="litros"
              rotulo="Quanto precisa"
              opcoes={[
                { valor: '40', rotulo: 'Até 40 L' },
                { valor: '60', rotulo: 'Até 60 L' },
              ]}
            />
            <p className="text-sm text-muted">Local pelo GPS: MT-220, a 38 km de Sinop</p>
            <button type="submit" className={buttonClassName('primary', 'w-full')}>
              Enviar pedido para Carla Mendes
            </button>
            <p className="text-xs text-muted">
              Gestora da filial Sinop · aprova com um toque no WhatsApp
            </p>
          </form>
        </Card>
      )}

      {emergencia === 'enviado' && (
        <Card className="flex flex-col gap-2 p-4" role="status">
          <StatusBadge tom="info">Pedido enviado às 07:52</StatusBadge>
          <p className="text-sm">
            Carla Mendes recebeu no WhatsApp. A resposta chega aqui e por mensagem.
          </p>
          <Link href={`${base}&emergencia=aprovado`} className={buttonClassName('ghost', 'w-full')}>
            Simular aprovação da gestora (demonstração)
          </Link>
        </Card>
      )}

      {emergencia === 'aprovado' && (
        <Card className="flex flex-col gap-2 p-4" role="status">
          <StatusBadge tom="sucesso">Liberado no Prime: 1 abastecimento até 40 L</StatusBadge>
          <p className="text-sm">
            Vale até 18:00 de hoje. Aprovado por Carla Mendes às 07:55 e registrado na auditoria.
          </p>
          <p className="text-sm font-semibold text-atencao">
            O checklist continua pendente. Faça assim que parar num lugar seguro.
          </p>
          <Link href={base} className={buttonClassName('primary', 'w-full')}>
            Entendi
          </Link>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="mb-2 font-bold text-ink">Avisos do checklist</h2>
        <ul className="flex flex-col divide-y divide-border">
          {d.avisos.map((a) => (
            <li key={a.titulo} className="py-2">
              <span className="block text-sm font-semibold">{a.titulo}</span>
              <span className="text-xs text-muted">{a.meta}</span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/campo/passagem"
          className={buttonClassName('ghost', 'min-h-16 flex-col gap-0')}
        >
          Peguei ou devolvi
          <span className="text-xs font-normal text-muted">início e fim do uso</span>
        </Link>
        <Link href="/campo/chamado" className={buttonClassName('ghost', 'min-h-16 flex-col gap-0')}>
          Abrir chamado<span className="text-xs font-normal text-muted">{d.chamadoAberto}</span>
        </Link>
      </div>
    </>
  );
}
