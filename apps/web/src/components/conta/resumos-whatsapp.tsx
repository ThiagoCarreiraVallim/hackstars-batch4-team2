'use client';
// Seção "Resumos no WhatsApp" da Minha conta (#104): um interruptor por resumo que o papel
// permite. A mudança vai pela Server Action (a API confere o papel e audita).
import { Switch, toast } from '@frota/ui';
import { useState, useTransition } from 'react';
import { alterarResumoAcao } from '@/lib/resumos-whatsapp/acoes';
import { avisoWhatsapp, type ResumosWhatsapp } from '@/lib/resumos-whatsapp/api';

export function ResumosWhatsappSecao({ inicial }: { inicial: ResumosWhatsapp }) {
  const [resumos, setResumos] = useState(inicial);
  const [pendente, iniciar] = useTransition();
  const aviso = avisoWhatsapp(resumos.whatsapp);

  function alternar(tipo: ResumosWhatsapp['assinaturas'][number]['tipo'], ativo: boolean) {
    iniciar(async () => {
      const r = await alterarResumoAcao(tipo, ativo);
      if (!r.ok) {
        toast.error(r.mensagem);
        return;
      }
      setResumos(r.resumos);
      toast.success(r.mensagem);
    });
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="resumos-whatsapp">
      <div className="flex flex-col gap-1">
        <h2 id="resumos-whatsapp" className="font-semibold">
          Resumos no WhatsApp
        </h2>
        <p className="text-sm text-muted-foreground">
          O assistente da frota manda o resumo sozinho, com os dados da sua área de acesso. Também
          dá para assinar pelo WhatsApp (&quot;assinar resumo semanal&quot;) e parar (&quot;parar
          resumos&quot;).
        </p>
      </div>
      {aviso ? (
        <p role="status" className="rounded-lg border border-border bg-background p-3 text-sm">
          {aviso}
        </p>
      ) : null}
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {resumos.assinaturas.map((a) => {
          const id = `resumo-${a.tipo}`;
          return (
            <li key={a.tipo} className="flex min-h-11 items-center gap-4 p-3">
              <label htmlFor={id} className="flex flex-1 cursor-pointer flex-col gap-0.5">
                <span className="font-medium text-ink">{a.titulo}</span>
                <span className="text-sm text-muted-foreground">
                  {a.disponivel ? a.agenda : 'Não está mais disponível para o seu perfil'} ·{' '}
                  {a.descricao}
                </span>
              </label>
              <Switch
                id={id}
                checked={a.ativo}
                disabled={pendente || (!a.disponivel && !a.ativo)}
                onCheckedChange={(ativo) => alternar(a.tipo, ativo)}
                aria-label={`${a.ativo ? 'Desligar' : 'Ligar'} ${a.titulo.toLowerCase()}`}
                className="h-6 w-11 [&>span]:size-5"
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
