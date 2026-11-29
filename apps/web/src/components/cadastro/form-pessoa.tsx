'use client';

// Formulário de pessoa do /cadastro: "Nova pessoa" (aba Novo cadastro) e o modal "Corrigir"
// (aba Pessoas). Campos de condutor e de gestor aparecem conforme o nível. A senha temporária
// do cadastro fica só no estado deste componente e aparece uma vez.
import { ROTULO_NIVEL, NIVEIS_CADASTRO } from '@frota/domain';
import { Button, SelectField, TextField } from '@frota/ui';
import { useState } from 'react';
import { DialogSenhaTemporaria } from '@/components/acesso/dialog-senha-temporaria';
import type { EstadoCadastro } from '@/lib/cadastro/acoes';
import type { Opcao, OpcaoSetor, OpcaoVeiculo, PessoaCadastro } from '@/lib/cadastro/api';
import { ListaErros } from './lista-erros';
import { useEnvio } from './use-envio';

export interface FormPessoaProps {
  modo: 'criar' | 'corrigir';
  acao: (anterior: EstadoCadastro, form: FormData) => Promise<EstadoCadastro>;
  filiais: Opcao[];
  setores: OpcaoSetor[];
  /** C4: departamentos ativos que o gestor de filial pode acompanhar. */
  setoresGestor?: Opcao[];
  veiculos?: OpcaoVeiculo[];
  inicial?: PessoaCadastro;
  /** Nível fixo em Operacional (o cadastro hoje é só do gestor de frota, #127). */
  soOperacao?: boolean;
  onSalvo?: (estado: EstadoCadastro) => void;
}

export function FormPessoa({
  modo,
  acao,
  filiais,
  setores,
  setoresGestor = [],
  veiculos = [],
  inicial,
  soOperacao = false,
  onSalvo,
}: FormPessoaProps) {
  const [papel, setPapel] = useState<string>(inicial?.papel ?? 'condutor');
  const [filialId, setFilialId] = useState(inicial?.filialId ?? filiais[0]?.id ?? '');
  const [senha, setSenha] = useState<EstadoCadastro['senha'] | null>(null);
  const { ref, estado, pendente, onSubmit } = useEnvio(acao, {
    limpar: modo === 'criar',
    onOk: (r) => {
      if (r.senha) setSenha(r.senha);
      onSalvo?.(r);
    },
  });

  const daFilial = setores.filter((s) => !s.filialId || s.filialId === filialId);
  const niveis = soOperacao ? (['condutor'] as const) : NIVEIS_CADASTRO;
  const criando = modo === 'criar';
  const id = (campo: string) => `${modo}-pessoa-${inicial?.id ?? 'nova'}-${campo}`;

  return (
    <>
      <form ref={ref} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <ListaErros erros={estado.ok === false ? estado.erros : undefined} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={id('nome')}
            name="nome"
            rotulo="Nome"
            defaultValue={inicial?.nome}
            required
          />
          <TextField
            id={id('cargo')}
            name="cargo"
            rotulo="Cargo"
            defaultValue={inicial?.cargo ?? ''}
          />
          <SelectField
            id={id('papel')}
            name="papel"
            rotulo="Nível de acesso"
            value={papel}
            onChange={(e) => setPapel(e.target.value)}
            opcoes={niveis.map((n) => ({ valor: n, rotulo: ROTULO_NIVEL[n] }))}
          />
          <SelectField
            id={id('filial')}
            name="filial_id"
            rotulo="Filial"
            value={filialId}
            onChange={(e) => setFilialId(e.target.value)}
            opcoes={filiais.map((f) => ({ valor: f.id, rotulo: f.nome }))}
          />
          {papel !== 'gestor_filial' && (
            <SelectField
              id={id('setor')}
              name="setor_id"
              rotulo="Setor"
              defaultValue={inicial?.setorId ?? ''}
              opcoes={[
                { valor: '', rotulo: 'Sem setor' },
                ...daFilial.map((s) => ({ valor: s.id, rotulo: s.nome })),
              ]}
            />
          )}
          <TextField
            id={id('celulares')}
            name="celulares"
            rotulo="Celulares (WhatsApp do agente)"
            inputMode="tel"
            placeholder="(65) 99999-0001; (65) 98888-0002"
            ajuda={
              criando
                ? 'DDD + número. Separe vários com ;. O primeiro é o WhatsApp do agente.'
                : `Atuais: ${inicial?.celulares.join(', ') || 'nenhum'}. Deixe em branco para manter; ou digite a lista nova, separada por ; (o primeiro é o WhatsApp do agente)`
            }
          />
          {papel === 'condutor' && (
            <TextField
              id={id('cnh')}
              name="cnh_validade"
              rotulo="Validade da CNH (mm/aaaa)"
              placeholder="03/2028"
              inputMode="numeric"
              defaultValue={inicial?.cnhValidade ?? ''}
            />
          )}
          {criando && papel === 'condutor' && (
            <>
              <SelectField
                id={id('veiculo')}
                name="veiculo_id"
                rotulo="Veículo"
                defaultValue=""
                opcoes={[
                  { valor: '', rotulo: 'Sem veículo fixo' },
                  ...veiculos
                    .filter((v) => v.filialId === filialId)
                    .map((v) => ({ valor: v.id, rotulo: v.placa })),
                ]}
              />
              <TextField
                id={id('cota')}
                name="cota_litros_mes"
                rotulo="Cota de combustível (L/mês)"
                inputMode="decimal"
                defaultValue="120"
              />
            </>
          )}
        </div>
        {papel === 'gestor_filial' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold text-ink">
              Setores que este gestor acompanha
            </legend>
            <p className="text-sm text-muted-foreground">
              O gestor só vê veículos, pessoas, gastos e metas dos setores marcados.
              {!criando && ' Sem marcar nenhum, os setores atuais ficam.'}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {setoresGestor.map((s) => (
                <label
                  key={s.id}
                  className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3"
                >
                  <input
                    type="checkbox"
                    name="setor_ids"
                    value={s.id}
                    className="size-5 accent-primary"
                  />
                  <span className="text-sm">{s.nome}</span>
                </label>
              ))}
              {!setoresGestor.length && (
                <p className="text-sm text-muted-foreground">Nenhum setor ativo.</p>
              )}
            </div>
          </fieldset>
        )}
        <div>
          <Button type="submit" disabled={pendente}>
            {criando ? 'Cadastrar pessoa' : 'Salvar correção'}
          </Button>
        </div>
      </form>
      {senha && (
        <DialogSenhaTemporaria
          nome={senha.nome}
          resultado={{
            senhaTemporaria: senha.senhaTemporaria,
            telefones: senha.telefones,
            foraDaFilial: false,
            contaCriada: true,
            desbloqueioImediato: true,
          }}
          onFechar={() => setSenha(null)}
        />
      )}
    </>
  );
}
