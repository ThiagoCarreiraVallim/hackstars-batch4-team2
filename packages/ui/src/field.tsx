import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cx } from './cx';

/** Mesmo visual do `Input` do shadcn, com alvo de toque de 44 px (R9). */
const CONTROLE =
  'min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-foreground shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm';

interface Comum {
  id: string;
  rotulo: string;
  ajuda?: ReactNode;
  erro?: string;
}

function Moldura({ id, rotulo, ajuda, erro, children }: Comum & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {rotulo}
      </label>
      {children}
      {ajuda && !erro && (
        <p id={`${id}-ajuda`} className="text-sm text-muted-foreground">
          {ajuda}
        </p>
      )}
      {erro && (
        <p id={`${id}-erro`} className="text-sm font-semibold text-critico">
          {erro}
        </p>
      )}
    </div>
  );
}

function aria({ id, ajuda, erro }: Comum) {
  return {
    'aria-invalid': erro ? true : undefined,
    'aria-describedby': erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined,
  } as const;
}

export type TextFieldProps = Comum & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>;

export function TextField({ id, rotulo, ajuda, erro, className, ...props }: TextFieldProps) {
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={erro}>
      <input
        id={id}
        className={cx(CONTROLE, className)}
        {...aria({ id, rotulo, ajuda, erro })}
        {...props}
      />
    </Moldura>
  );
}

export type SelectFieldProps = Comum &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & {
    opcoes: { valor: string; rotulo: string }[];
  };

export function SelectField({
  id,
  rotulo,
  ajuda,
  erro,
  opcoes,
  className,
  ...props
}: SelectFieldProps) {
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={erro}>
      <select
        id={id}
        className={cx(CONTROLE, className)}
        {...aria({ id, rotulo, ajuda, erro })}
        {...props}
      >
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.rotulo}
          </option>
        ))}
      </select>
    </Moldura>
  );
}

export type TextAreaFieldProps = Comum & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'>;

export function TextAreaField({
  id,
  rotulo,
  ajuda,
  erro,
  className,
  ...props
}: TextAreaFieldProps) {
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={erro}>
      <textarea
        id={id}
        rows={4}
        className={cx(CONTROLE, 'py-2', className)}
        {...aria({ id, rotulo, ajuda, erro })}
        {...props}
      />
    </Moldura>
  );
}
