// Modal "Escanear o veículo" (V2-M1) em tela cheia. Server Component: cada botão é um link
// para a próxima etapa (?qr=mirar|placa|lido). A câmera é simulada na demo.
import { LinkPadrao, buttonClassName, cx, type LinkComponent } from '@frota/ui';
import type { ModalQr } from '@/lib/campo-inicio';
import type { LeituraQr } from '@/lib/dados';
import { formatarPlaca } from '@/lib/formatar';

export interface ModalQrProps {
  modal: ModalQr;
  /** Veículo encontrado (só na etapa "lido"); null = placa fora da frota. */
  leitura: LeituraQr | null;
  urls: { fechar: string; mirar: string; lido: string; placa: string; acao: string };
  /** Campos escondidos do formulário da placa (ex.: cenário da demo). */
  ocultos?: Record<string, string>;
  Link?: LinkComponent;
}

const CANTO = 'absolute size-12 border-accent';

export function ModalQrVeiculo({
  modal,
  leitura,
  urls,
  ocultos = {},
  Link = LinkPadrao,
}: ModalQrProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-qr-titulo"
      className="fixed inset-0 z-50 flex flex-col gap-4 overflow-y-auto bg-ink px-4 pt-2.5 pb-6 text-white"
    >
      <div className="flex items-center justify-between">
        <strong id="modal-qr-titulo" className="text-[17px]">
          Escanear o veículo
        </strong>
        <Link
          href={urls.fechar}
          aria-label="Fechar"
          className="-mr-2.5 flex size-11 items-center justify-center text-2xl"
        >
          <span aria-hidden="true">×</span>
        </Link>
      </div>

      {modal.etapa === 'mirar' && (
        <div className="flex flex-1 flex-col gap-4">
          <div aria-hidden="true" className="relative mt-6 size-64 self-center">
            <span className={cx(CANTO, 'top-0 left-0 rounded-tl-xl border-t-4 border-l-4')} />
            <span className={cx(CANTO, 'top-0 right-0 rounded-tr-xl border-t-4 border-r-4')} />
            <span className={cx(CANTO, 'bottom-0 left-0 rounded-bl-xl border-b-4 border-l-4')} />
            <span className={cx(CANTO, 'right-0 bottom-0 rounded-br-xl border-r-4 border-b-4')} />
            <span className="absolute inset-[70px] flex items-center justify-center rounded-lg bg-primary text-center text-xs text-white/80">
              adesivo QR
              <br />
              {formatarPlaca(modal.placa)}
            </span>
          </div>
          <p className="text-center text-base font-bold leading-snug">
            Aponte para o adesivo QR na coluna da porta do motorista
          </p>
          <p className="text-center text-[13px] leading-relaxed text-white/80">
            No Android, também vale encostar o celular na tag NFC. O código muda a cada toque, então
            foto do adesivo não serve.
          </p>
          <div className="mt-auto flex flex-col gap-2.5">
            <Link
              href={urls.lido}
              className={buttonClassName('accent', 'min-h-14 w-full text-base')}
            >
              Simular leitura do QR
            </Link>
            <Link
              href={urls.placa}
              className="flex min-h-12 items-center justify-center rounded-xl border border-white/40 text-[15px] font-semibold"
            >
              Sem adesivo? Digitar a placa
            </Link>
          </div>
        </div>
      )}

      {modal.etapa === 'placa' && (
        <form action={urls.acao} method="get" className="flex flex-1 flex-col gap-4 pt-6">
          {Object.entries({ ...ocultos, qr: 'lido' }).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <label htmlFor="placa-digitada" className="text-base font-bold">
            Placa do veículo
          </label>
          <input
            id="placa-digitada"
            name="placa"
            defaultValue={modal.erro ? modal.placa : ''}
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="ABC1D23"
            aria-invalid={modal.erro ? true : undefined}
            aria-describedby={modal.erro ? 'placa-erro' : undefined}
            className="min-h-14 rounded-xl border border-white/40 bg-white px-4 text-xl font-bold tracking-widest text-ink uppercase"
          />
          {modal.erro && (
            <p
              id="placa-erro"
              role="alert"
              className="rounded-lg bg-critico-suave p-3 text-sm text-critico"
            >
              {modal.erro}
            </p>
          )}
          <p className="text-[13px] text-white/80">
            Use só se o adesivo estiver danificado. A gestão vê que a placa foi digitada.
          </p>
          <div className="mt-auto flex flex-col gap-2.5">
            <button
              type="submit"
              className={buttonClassName('accent', 'min-h-14 w-full text-base')}
            >
              Confirmar placa
            </button>
            <Link
              href={urls.mirar}
              className="flex min-h-12 items-center justify-center rounded-xl border border-white/40 text-[15px] font-semibold"
            >
              Voltar para a câmera
            </Link>
          </div>
        </form>
      )}

      {modal.etapa === 'lido' && !leitura && (
        <div className="flex flex-1 flex-col gap-4 pt-8 text-center" role="alert">
          <span className="text-2xl font-extrabold">{formatarPlaca(modal.placa)}</span>
          <p className="text-[15px] text-white/80">Esta placa não está na frota.</p>
          <Link href={urls.placa} className={buttonClassName('accent', 'mt-auto min-h-14 w-full')}>
            Digitar de novo
          </Link>
        </div>
      )}

      {modal.etapa === 'lido' && leitura && (
        <div className="flex flex-1 flex-col gap-4" role="status">
          <div className="flex flex-col items-center gap-2.5 pt-8 text-center">
            <span
              aria-hidden="true"
              className="flex size-18 items-center justify-center rounded-full bg-sucesso-suave text-3xl font-bold text-sucesso"
            >
              ✓
            </span>
            <span className="text-[26px] font-extrabold tracking-wide">
              {formatarPlaca(leitura.placa)}
            </span>
            <span className="text-[15px] text-white/80">{leitura.descricao}</span>
          </div>
          <dl className="flex flex-col rounded-xl bg-primary px-3.5 py-1.5 text-sm">
            {[
              ['Condutor desta semana', leitura.condutorDaSemana ? 'você' : 'outro condutor'],
              ['QR lido', leitura.lidoEm],
              ['Último checklist', leitura.ultimoChecklist],
            ].map(([rotulo, valor], i) => (
              <div
                key={rotulo}
                className={cx(
                  'flex min-h-10 items-center justify-between gap-3',
                  i < 2 && 'border-b border-white/15',
                )}
              >
                <dt className="text-white/80">{rotulo}</dt>
                <dd className="font-bold">{valor}</dd>
              </div>
            ))}
          </dl>
          {!leitura.condutorDaSemana && (
            <p className="rounded-lg bg-atencao-suave p-3 text-sm text-atencao">
              Este veículo está com outro condutor. Faça a passagem antes de usar.
            </p>
          )}
          <div className="mt-auto flex flex-col gap-2.5">
            <Link
              href={`/campo/checklist?veiculo=${leitura.placa}`}
              className={buttonClassName('accent', 'min-h-14 w-full text-base')}
            >
              Começar checklist
            </Link>
            <Link
              href="/campo/passagem?modo=passar"
              className="flex min-h-12 items-center justify-center rounded-xl border border-white/40 text-[15px] font-semibold"
            >
              Vai passar o veículo? Fazer passagem
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
