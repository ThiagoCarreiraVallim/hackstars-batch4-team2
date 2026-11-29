// Aba "Ordens de serviço" da tela de chamados: lista (mock) e cadastro manual de OS. Mesmo
// conteúdo do bloco que ficava abaixo do kanban antigo.
import { MANUTENCAO_TIPOS } from '@frota/domain';
import {
  AvisoSimulado,
  DataTable,
  Secao,
  SecaoCabecalho,
  SelectField,
  TextAreaField,
  TextField,
} from '@frota/ui';
import Link from 'next/link';
import { FormAcao } from '@/components/form-acao';
import { acaoCadastrarOs } from '@/lib/acoes-gestao';
import { TIPO_OS_ROTULOS, type OrdemServico } from '@/lib/dados';
import { formatarData, formatarMoeda, formatarPlaca } from '@/lib/formatar';

const ROTULOS_OS = {
  placa: 'Placa',
  tipo: 'Tipo',
  descricao: 'Serviço',
  prestador: 'Prestador',
  custo: 'Valor',
  km: 'Hodômetro',
  data: 'Data',
  chamado: 'Chamado',
};

export function OrdensServico({ ordens, podeOs }: { ordens: OrdemServico[]; podeOs: boolean }) {
  return (
    <Secao>
      <SecaoCabecalho
        titulo="Ordens de serviço"
        descricao="Cadastro manual pela gestão de frota. Cada OS liga o serviço ao veículo e ao chamado de origem."
        acao={<AvisoSimulado texto="lista simulada" />}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <DataTable<OrdemServico>
          legenda="Ordens de serviço"
          linhas={ordens}
          chaveLinha={(o) => o.id}
          vazio="Nenhuma OS cadastrada."
          colunas={[
            { chave: 'n', titulo: 'OS', render: (o) => <strong>#{o.numero}</strong> },
            { chave: 'data', titulo: 'Data', render: (o) => formatarData(o.data) },
            {
              chave: 'placa',
              titulo: 'Veículo',
              render: (o) => (
                <Link
                  href={`/veiculos/${o.placa}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {formatarPlaca(o.placa)}
                </Link>
              ),
            },
            {
              chave: 'servico',
              titulo: 'Serviço',
              render: (o) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{o.descricao}</span>
                  <span className="text-xs text-muted-foreground">
                    {TIPO_OS_ROTULOS[o.tipo]} · {o.prestador ?? 'sem prestador'}
                  </span>
                </span>
              ),
            },
            {
              chave: 'chamado',
              titulo: 'Chamado',
              render: (o) => (o.chamadoNumero ? `#${o.chamadoNumero}` : '—'),
            },
            {
              chave: 'valor',
              titulo: 'Valor',
              alinhar: 'direita',
              render: (o) => formatarMoeda(o.custo),
            },
            { chave: 'por', titulo: 'Cadastrada por', render: (o) => o.criadoPor },
          ]}
        />
        {podeOs ? (
          <section aria-labelledby="nova-os" className="rounded-xl bg-background p-4">
            <h3 id="nova-os" className="mb-3 font-bold text-ink">
              Cadastrar OS manualmente
            </h3>
            <FormAcao acao={acaoCadastrarOs} botao="Cadastrar OS" rotulos={ROTULOS_OS}>
              <div className="grid grid-cols-2 gap-3">
                <TextField id="os-placa" name="placa" rotulo="Placa" required autoComplete="off" />
                <SelectField
                  id="os-tipo"
                  name="tipo"
                  rotulo="Tipo"
                  defaultValue="corretiva"
                  opcoes={MANUTENCAO_TIPOS.map((t) => ({ valor: t, rotulo: TIPO_OS_ROTULOS[t] }))}
                />
              </div>
              <TextAreaField
                id="os-descricao"
                name="descricao"
                rotulo="Serviço"
                rows={2}
                required
              />
              <TextField id="os-prestador" name="prestador" rotulo="Prestador (opcional)" />
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  id="os-custo"
                  name="custo"
                  rotulo="Valor (R$)"
                  inputMode="decimal"
                  defaultValue="0"
                />
                <TextField id="os-km" name="km" rotulo="Hodômetro (opcional)" inputMode="numeric" />
                <TextField
                  id="os-data"
                  name="data"
                  rotulo="Data"
                  type="date"
                  defaultValue="2026-11-28"
                />
                <TextField id="os-chamado" name="chamado" rotulo="Chamado (opcional)" />
              </div>
            </FormAcao>
          </section>
        ) : (
          <p className="text-sm text-muted-foreground">
            Seu perfil só consulta as ordens de serviço.
          </p>
        )}
      </div>
    </Secao>
  );
}
