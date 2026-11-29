// Cabeçalho escuro do /campo (viewOp): marcas e "Sair", saudação, perfil, filial,
// departamento e hora de Cuiabá, e a troca de veículo. Vermelho escuro com o veículo
// bloqueado (C2).
import { Badge, Button, cn } from '@frota/ui';
import Image from 'next/image';
import { sair } from '@/lib/acoes-sessao';
import { TrocaVeiculo, type OpcaoVeiculo } from './troca-veiculo';

export interface CabecalhoCampoProps {
  primeiroNome?: string;
  filial?: string | null;
  departamento?: string | null;
  hora: string;
  bloqueado?: boolean;
  veiculos?: OpcaoVeiculo[];
  veiculoAtual?: string;
}

export function CabecalhoCampo({
  primeiroNome,
  filial,
  departamento,
  hora,
  bloqueado = false,
  veiculos = [],
  veiculoAtual,
}: CabecalhoCampoProps) {
  return (
    <header
      data-bloqueado={bloqueado ? 'true' : undefined}
      // #7F1D1D: vermelho escuro do protótipo para o veículo bloqueado (issue #55).
      className={cn(
        'flex flex-col gap-2 px-4 pt-3 pb-4 text-sidebar-foreground',
        bloqueado ? 'bg-[#7F1D1D]' : 'bg-sidebar',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 items-center rounded-md bg-white px-1.5">
            <Image
              src="/marca/frotai-icone.png"
              alt="FrotAI"
              width={150}
              height={76}
              className="h-6 w-auto"
            />
          </span>
          <span className="flex h-8 items-center rounded-md bg-white px-1.5">
            <Image
              src="/marca/cliente-amazonia.png"
              alt="Amazônia Máquinas"
              width={320}
              height={87}
              className="h-6 w-auto"
            />
          </span>
        </span>
        <form action={sair}>
          <Button
            type="submit"
            variant="ghost"
            className="text-white hover:bg-white/10 hover:text-white"
          >
            Sair
          </Button>
        </form>
      </div>
      {primeiroNome && (
        <>
          <p className="text-xl font-bold text-white">Olá, {primeiroNome}</p>
          <Badge variant="secondary" className="w-fit">
            Condutor
          </Badge>
          {filial && <p className="text-sm font-semibold text-white">Filial {filial}</p>}
          <p className="text-sm tabular-nums">
            {departamento ? `${departamento} · ` : ''}
            {hora}
          </p>
          {veiculoAtual && veiculos.length >= 2 && (
            <TrocaVeiculo opcoes={veiculos} atual={veiculoAtual} />
          )}
        </>
      )}
    </header>
  );
}
