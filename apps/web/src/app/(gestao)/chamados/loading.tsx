import { PaginaCabecalho } from '@frota/ui';
import { KanbanCarregando } from '@/components/chamados/estados-chamados';

export default function CarregandoChamados() {
  return (
    <>
      <PaginaCabecalho
        titulo="Chamados"
        subtitulo="Valide, trate e resolva. Quem pediu acompanha o status pelo WhatsApp."
      />
      <KanbanCarregando />
    </>
  );
}
