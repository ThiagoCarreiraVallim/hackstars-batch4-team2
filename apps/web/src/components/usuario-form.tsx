'use client';
// Formulário de criar/editar usuário. Envia por Server Action (lib/usuarios/acoes.ts); o
// token e a chamada à API ficam no servidor.
import { Button, TextField, buttonVariants } from '@frota/ui';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { HINT_SETORES } from '@/lib/departamentos/formulario';
import type { EstadoFormulario } from '@/lib/usuarios/acoes';
import { SetoresCheckbox, type OpcaoSetor } from './departamentos/setores-checkbox';

export interface OpcaoPapel {
  valor: string;
  rotulo: string;
}

export interface UsuarioFormProps {
  modo: 'criar' | 'editar';
  papeis: OpcaoPapel[];
  /** Server Action já ligada (no editar, com o id). */
  acao: (anterior: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;
  inicial?: NonNullable<EstadoFormulario['valores']>;
  /** Departamentos ativos: setores que o gestor de filial pode acompanhar (C4). */
  setores?: OpcaoSetor[];
  /** No editar: WhatsApp do agente atual, já mascarado pela API (null = nenhum). */
  telefoneAtual?: string | null;
}

export function UsuarioForm({
  modo,
  papeis,
  acao,
  inicial = {},
  setores = [],
  telefoneAtual = null,
}: UsuarioFormProps) {
  const [estado, enviar, pendente] = useActionState(acao, { valores: inicial });
  const v = estado.valores ?? inicial;
  const erros = estado.erros ?? {};
  const criando = modo === 'criar';
  const [gestorFilial, setGestorFilial] = useState(() => !!v.papeis?.includes('gestor_filial'));
  const [marcados, setMarcados] = useState<string[]>(() => v.departamentos ?? []);
  return (
    <form action={enviar} className="flex max-w-2xl flex-col gap-5" noValidate>
      {estado.erro && (
        <p
          role="alert"
          className="rounded-lg bg-critico-suave px-4 py-3 text-sm font-semibold text-critico"
        >
          {estado.erro}
        </p>
      )}
      <TextField
        id="username"
        name="username"
        rotulo="Usuário (login)"
        defaultValue={v.username ?? ''}
        readOnly={!criando}
        disabled={!criando}
        required={criando}
        autoComplete="off"
        ajuda={criando ? 'Letras, números e _. Não pode ser alterado depois.' : undefined}
        erro={erros.username}
      />
      <TextField
        id="nome"
        name="nome"
        rotulo="Nome"
        defaultValue={v.nome ?? ''}
        required
        erro={erros.nome}
      />
      <TextField
        id="email"
        name="email"
        type="email"
        rotulo="E-mail"
        defaultValue={v.email ?? ''}
        erro={erros.email}
      />
      <TextField
        id="telefone"
        name="telefone"
        type="tel"
        inputMode="tel"
        rotulo="WhatsApp do agente"
        placeholder="(66) 99999-0001"
        defaultValue={v.telefone ?? ''}
        autoComplete="off"
        ajuda={
          criando
            ? 'DDD + número. O agente de WhatsApp reconhece a pessoa por este número.'
            : `Atual: ${telefoneAtual ?? 'nenhum'}. Deixe em branco para manter.`
        }
        erro={erros.telefone}
      />
      {!criando && telefoneAtual && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="remover_telefone" className="size-5 accent-primary" />
          <span className="text-sm">Remover o WhatsApp do agente</span>
        </label>
      )}
      <TextField
        id="senha"
        name="senha"
        type="password"
        rotulo={criando ? 'Senha' : 'Nova senha'}
        required={criando}
        autoComplete="new-password"
        ajuda={criando ? 'Mínimo de 8 caracteres.' : 'Deixe em branco para manter a atual.'}
        erro={erros.senha}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-ink">Perfis de acesso</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {papeis.map((p) => (
            <label
              key={p.valor}
              className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"
            >
              <input
                type="checkbox"
                name="papeis"
                value={p.valor}
                defaultChecked={v.papeis?.includes(p.valor)}
                onChange={
                  p.valor === 'gestor_filial'
                    ? (e) => setGestorFilial(e.currentTarget.checked)
                    : undefined
                }
                className="size-5 accent-primary"
              />
              <span className="text-sm">{p.rotulo}</span>
            </label>
          ))}
        </div>
        {erros.papeis && <p className="text-sm font-semibold text-critico">{erros.papeis}</p>}
      </fieldset>
      {gestorFilial && (
        <SetoresCheckbox
          name="departamentos"
          legenda="Setores que este gestor acompanha"
          ajuda={HINT_SETORES}
          opcoes={setores}
          selecionados={marcados}
          onChange={setMarcados}
          erro={erros.departamentos}
        />
      )}
      {!criando && (
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="suspenso"
            defaultChecked={v.suspenso}
            className="size-5 accent-primary"
          />
          <span className="text-sm">
            <strong>Conta suspensa</strong> (impede o login sem apagar o usuário)
          </span>
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={pendente}>
          {criando ? 'Criar usuário' : 'Salvar alterações'}
        </Button>
        <Link href="/usuarios" className={buttonVariants({ variant: 'outline' })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
