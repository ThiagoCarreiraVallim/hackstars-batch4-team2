// Aba "Subunidades" de /configuracoes (sem mudança de comportamento: saiu da página para ela
// ficar fina). Ainda lê o cadastro em memória de lib/dados (fora do escopo da F14).
import { DataTable, Secao, SecaoCabecalho, SelectField, TextField, cx } from '@frota/ui';
import Link from 'next/link';
import { FormAcao } from '@/components/form-acao';
import type { EstadoForm } from '@/lib/estado-form';
import {
  TIPOS_SUBUNIDADE,
  TIPO_SUBUNIDADE_ROTULOS,
  type Subunidade,
  type TipoSubunidade,
} from '@/lib/dados';

export interface SubunidadesProps {
  subunidades: Subunidade[];
  tipo: TipoSubunidade;
  acao: (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;
}

export function Subunidades({ subunidades, tipo, acao }: SubunidadesProps) {
  const lista = subunidades.filter((s) => s.tipo === tipo);
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Secao>
        <SecaoCabecalho
          titulo="Subunidades"
          descricao="Filiais, departamentos e centros de custo usados nos filtros dos painéis e no agrupamento do fechamento mensal."
        />
        <nav aria-label="Tipo de subunidade" className="mb-4 flex flex-wrap gap-2">
          {TIPOS_SUBUNIDADE.map((x) => (
            <Link
              key={x}
              href={`/configuracoes?aba=subunidades&tipo=${x}`}
              scroll={false}
              aria-current={x === tipo ? 'true' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center rounded-full px-4 text-sm',
                x === tipo
                  ? 'bg-ink font-bold text-white'
                  : 'border border-border bg-white font-semibold',
              )}
            >
              {TIPO_SUBUNIDADE_ROTULOS[x].plural} · {subunidades.filter((s) => s.tipo === x).length}
            </Link>
          ))}
        </nav>
        <DataTable<Subunidade>
          legenda={TIPO_SUBUNIDADE_ROTULOS[tipo].plural}
          linhas={lista}
          chaveLinha={(s) => s.id}
          vazio="Nenhuma subunidade cadastrada."
          colunas={[
            { chave: 'codigo', titulo: 'Código', render: (s) => <strong>{s.codigo}</strong> },
            { chave: 'nome', titulo: 'Nome', render: (s) => s.nome },
            {
              chave: 'veiculos',
              titulo: 'Veículos',
              alinhar: 'direita',
              render: (s) => (s.veiculos === null ? '—' : s.veiculos),
            },
          ]}
        />
      </Secao>
      <Secao>
        <SecaoCabecalho titulo="Nova subunidade" nivel={2} />
        <FormAcao
          acao={acao}
          botao="Cadastrar"
          rotulos={{ tipo: 'Tipo', codigo: 'Código', nome: 'Nome' }}
        >
          <SelectField
            id="sub-tipo"
            name="tipo"
            rotulo="Tipo"
            defaultValue={tipo}
            opcoes={TIPOS_SUBUNIDADE.map((x) => ({
              valor: x,
              rotulo: TIPO_SUBUNIDADE_ROTULOS[x].rotulo,
            }))}
          />
          <TextField
            id="sub-codigo"
            name="codigo"
            rotulo="Código"
            placeholder="CC-5010"
            autoComplete="off"
          />
          <TextField id="sub-nome" name="nome" rotulo="Nome" />
        </FormAcao>
      </Secao>
    </div>
  );
}
