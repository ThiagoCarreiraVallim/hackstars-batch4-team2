// Abas de /configuracoes (#91), todas lidas da API: regras de abastecimento e tanque por
// modelo (editáveis), modelo de checklist vigente e prazos do checklist semanal (só leitura,
// a API não tem rota de edição) e subunidades.
import { APROVACAO_AUTOMATICA_MIN, PRAZO_HORA } from '@frota/domain';
import {
  Badge,
  DataTable,
  EstadoVazio,
  Secao,
  SecaoCabecalho,
  SelectField,
  TextField,
  cx,
} from '@frota/ui';
import Link from 'next/link';
import { FormAcao } from '@/components/form-acao';
import {
  acaoCadastrarSubunidade,
  acaoSalvarRegras,
  acaoSalvarTanques,
} from '@/lib/configuracoes/acoes';
import {
  TIPOS_SUBUNIDADE_TELA,
  TIPO_SUBUNIDADE_ROTULOS,
  type ModeloChecklist,
  type Regra,
  type Subunidade,
  type Tanque,
  type TipoSubunidadeTela,
} from '@/lib/configuracoes/api';
import { COMBUSTIVEIS_REGRA } from '@/lib/configuracoes/formulario';
import type { DadosRegras } from '@/lib/configuracoes/tela';
import { formatarDataHora } from '@/lib/formatar';

const COMBUSTIVEL_ROTULOS = { gasolina: 'Gasolina', etanol: 'Etanol', diesel: 'Diesel' } as const;

/** Valores do manual de bloqueios, usados quando ainda não há regra geral. */
const PADRAO: Pick<
  Regra,
  'horaInicio' | 'horaFim' | 'intervaloMinimoMin' | 'maxPorDia' | 'faixasKmL'
> = {
  horaInicio: '05:00',
  horaFim: '21:00',
  intervaloMinimoMin: 120,
  maxPorDia: 3,
  faixasKmL: {},
};

const resumoRegra = (r: Regra) =>
  `${r.horaInicio} às ${r.horaFim} · intervalo ${r.intervaloMinimoMin} min · até ${r.maxPorDia} por dia`;

export function SecaoRegras({ dados }: { dados: DadosRegras }) {
  const { geral, especificas, tanques } = dados;
  const r = geral ?? PADRAO;
  return (
    <>
      <Secao>
        <SecaoCabecalho
          titulo="Abastecimento fora do normal · F14"
          descricao={
            geral
              ? `Regra geral, versão ${geral.versao}, alterada em ${formatarDataHora(geral.atualizadoEm)}. Fora destas regras o Prime recusa ou o abastecimento vira alerta para a gestão confirmar.`
              : 'Ainda não há regra geral ativa. Os valores abaixo são o padrão do manual de bloqueios; salve para criar a regra.'
          }
        />
        <FormAcao
          acao={acaoSalvarRegras}
          botao={geral ? 'Salvar regras' : 'Criar regra geral'}
          rotulos={{
            janela: 'Janela de horário',
            horaInicio: 'Das',
            horaFim: 'Até',
            intervalo: 'Intervalo mínimo',
            maximoDia: 'Abastecimentos por dia',
            gasolina: 'Faixa da gasolina',
            etanol: 'Faixa do etanol',
            diesel: 'Faixa do diesel',
          }}
        >
          {geral && <input type="hidden" name="id" value={geral.id} />}
          <fieldset className="grid gap-4 md:grid-cols-4">
            <legend className="mb-2 font-semibold text-ink">
              Quando pode abastecer (horário de Cuiabá)
            </legend>
            <TextField
              id="horaInicio"
              name="horaInicio"
              rotulo="Das"
              type="time"
              defaultValue={r.horaInicio}
            />
            <TextField
              id="horaFim"
              name="horaFim"
              rotulo="Até"
              type="time"
              defaultValue={r.horaFim}
            />
            <TextField
              id="intervalo"
              name="intervalo"
              rotulo="Intervalo mínimo (min)"
              inputMode="numeric"
              defaultValue={String(r.intervaloMinimoMin)}
            />
            <TextField
              id="maximoDia"
              name="maximoDia"
              rotulo="Máximo por dia"
              inputMode="numeric"
              defaultValue={String(r.maxPorDia)}
            />
          </fieldset>
          <fieldset className="grid gap-4 md:grid-cols-3">
            <legend className="mb-2 font-semibold text-ink">
              Média esperada (km/l) · em branco, sem faixa para o combustível
            </legend>
            {COMBUSTIVEIS_REGRA.map((c) => (
              <div key={c} className="grid grid-cols-2 gap-2">
                <TextField
                  id={`${c}Min`}
                  name={`${c}Min`}
                  rotulo={`${COMBUSTIVEL_ROTULOS[c]} · mín.`}
                  inputMode="decimal"
                  defaultValue={r.faixasKmL[c] ? String(r.faixasKmL[c].min) : ''}
                />
                <TextField
                  id={`${c}Max`}
                  name={`${c}Max`}
                  rotulo="máx."
                  inputMode="decimal"
                  defaultValue={r.faixasKmL[c] ? String(r.faixasKmL[c].max) : ''}
                />
              </div>
            ))}
          </fieldset>
        </FormAcao>
      </Secao>

      {especificas.length > 0 && (
        <Secao>
          <SecaoCabecalho
            titulo="Regras por filial ou veículo"
            descricao="Valem no lugar da geral para o alvo (veículo antes de filial)."
            nivel={2}
          />
          <DataTable<Regra>
            legenda="Regras específicas ativas"
            linhas={especificas}
            chaveLinha={(x) => x.id}
            colunas={[
              {
                chave: 'escopo',
                titulo: 'Vale para',
                render: (x) => (x.escopo === 'filial' ? 'Filial' : 'Veículo'),
              },
              { chave: 'regra', titulo: 'Regra', render: resumoRegra },
              {
                chave: 'versao',
                titulo: 'Versão',
                alinhar: 'direita',
                render: (x) => x.versao,
              },
              {
                chave: 'atualizado',
                titulo: 'Alterada em',
                render: (x) => formatarDataHora(x.atualizadoEm),
              },
            ]}
          />
        </Secao>
      )}

      <Secao>
        <SecaoCabecalho
          titulo="Capacidade do tanque por modelo"
          descricao="Litros acima da capacidade do modelo tornam o abastecimento suspeito."
          nivel={2}
        />
        {tanques.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum modelo com tanque cadastrado."
            descricao="Os modelos entram pelo cadastro de veículos e pela importação do Prime."
          />
        ) : (
          <FormAcao
            acao={acaoSalvarTanques}
            botao="Salvar tanques"
            rotulos={Object.fromEntries(
              tanques.map((t) => [`tanque:${t.id}`, `Tanque do ${t.marca} ${t.modelo}`]),
            )}
          >
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              {tanques.map((t: Tanque) => (
                <TextField
                  key={t.id}
                  id={`tanque-${t.id}`}
                  name={`tanque:${t.id}`}
                  rotulo={`${t.marca} ${t.modelo} (L)`}
                  ajuda={`${t.veiculos} ${t.veiculos === 1 ? 'veículo' : 'veículos'}`}
                  inputMode="decimal"
                  defaultValue={String(t.capacidadeL)}
                />
              ))}
            </div>
          </FormAcao>
        )}
      </Secao>
    </>
  );
}

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Prazos do checklist semanal (regra em @frota/domain, sem edição pela tela). */
export const PARAMETROS_SEMANAL = [
  { rotulo: 'Prazo da entrega', valor: `toda ${DIAS[5]} às ${PRAZO_HORA}h (horário de Cuiabá)` },
  {
    rotulo: 'Sem entrega no prazo',
    valor: 'o cartão do veículo é bloqueado no Prime até o checklist chegar',
  },
  {
    rotulo: 'Entrega fora do prazo',
    valor: `aprovada sozinha em ${APROVACAO_AUTOMATICA_MIN} min, ou antes pelo gestor`,
  },
  { rotulo: 'Lembrete', valor: 'quando faltam menos de 24 h para o prazo' },
];

export function SecaoChecklist({ modelo }: { modelo: ModeloChecklist | null }) {
  return (
    <>
      <Secao>
        <SecaoCabecalho
          titulo="Checklist semanal · prazos"
          descricao="Regra do contrato C2, igual para toda a frota. Mudar exige nova versão do sistema."
        />
        <dl className="grid gap-3 sm:grid-cols-2">
          {PARAMETROS_SEMANAL.map((p) => (
            <div key={p.rotulo} className="rounded-lg border border-border p-3">
              <dt className="text-sm text-muted-foreground">{p.rotulo}</dt>
              <dd className="font-semibold text-ink">{p.valor}</dd>
            </div>
          ))}
        </dl>
      </Secao>
      <Secao>
        {modelo === null ? (
          <EstadoVazio
            titulo="Nenhum modelo de checklist ativo."
            descricao="Sem modelo ativo o condutor não consegue enviar o checklist. Cadastre um modelo no banco (seed ou migração)."
          />
        ) : (
          <>
            <SecaoCabecalho
              titulo={`Modelo vigente · ${modelo.nome}`}
              descricao={`Versão ${modelo.versao}: ${modelo.fotos.length} fotos, ${modelo.perguntas.length} perguntas e ${modelo.itens.length} itens de conferência.`}
              nivel={2}
            />
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 font-semibold text-ink">Fotos</h3>
                <ol className="flex flex-col gap-1 text-sm">
                  {[...modelo.fotos]
                    .sort((a, b) => a.ordem - b.ordem)
                    .map((f) => (
                      <li key={f.id} className="flex items-center justify-between gap-2">
                        <span>{f.rotulo}</span>
                        <Badge variant={f.obrigatoria ? 'default' : 'outline'}>
                          {f.obrigatoria ? 'obrigatória' : 'opcional'}
                        </Badge>
                      </li>
                    ))}
                </ol>
              </div>
              <div>
                <h3 className="mb-2 font-semibold text-ink">Perguntas Sim/Não</h3>
                {modelo.perguntas.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem perguntas neste modelo.</p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {modelo.perguntas.map((p) => (
                      <li key={p.codigo} className="flex flex-col">
                        <span>{p.rotulo}</span>
                        <span className="text-xs text-muted-foreground">
                          problema quando “{p.problemaQuando === 'sim' ? 'Sim' : 'Não'}”
                          {p.abreChamado && p.categoriaChamado
                            ? ` · abre chamado de ${p.categoriaChamado}`
                            : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </Secao>
    </>
  );
}

export function SecaoSubunidades({
  tipo,
  subunidades,
}: {
  tipo: TipoSubunidadeTela;
  subunidades: Subunidade[];
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Secao>
        <SecaoCabecalho
          titulo="Subunidades"
          descricao={
            <>
              Centros de custo, regionais e outros agrupamentos do fechamento mensal. Filiais ficam
              em{' '}
              <Link href="/cadastro" className="font-medium text-primary hover:underline">
                Cadastro
              </Link>{' '}
              e departamentos em{' '}
              <Link href="/departamentos" className="font-medium text-primary hover:underline">
                Departamentos
              </Link>
              .
            </>
          }
        />
        <nav aria-label="Tipo de subunidade" className="mb-4 flex flex-wrap gap-2">
          {TIPOS_SUBUNIDADE_TELA.map((x) => (
            <Link
              key={x}
              href={`/configuracoes?aba=subunidades&tipo=${x}`}
              scroll={false}
              aria-current={x === tipo ? 'true' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center rounded-full px-4 text-sm',
                x === tipo
                  ? 'bg-ink font-bold text-white'
                  : 'border border-border bg-card font-semibold',
              )}
            >
              {TIPO_SUBUNIDADE_ROTULOS[x].plural}
            </Link>
          ))}
        </nav>
        <DataTable<Subunidade>
          legenda={TIPO_SUBUNIDADE_ROTULOS[tipo].plural}
          linhas={subunidades}
          chaveLinha={(s) => s.id}
          vazio={`Nenhum ${TIPO_SUBUNIDADE_ROTULOS[tipo].rotulo.toLowerCase()} cadastrado.`}
          colunas={[
            { chave: 'codigo', titulo: 'Código', render: (s) => <strong>{s.codigo}</strong> },
            { chave: 'nome', titulo: 'Nome', render: (s) => s.nome },
            {
              chave: 'veiculos',
              titulo: 'Veículos',
              alinhar: 'direita',
              render: (s) => s.veiculos,
            },
            {
              chave: 'situacao',
              titulo: 'Situação',
              render: (s) => (
                <Badge variant={s.ativo ? 'ok' : 'outline'}>{s.ativo ? 'ativa' : 'inativa'}</Badge>
              ),
            },
          ]}
        />
      </Secao>
      <Secao>
        <SecaoCabecalho titulo="Nova subunidade" nivel={2} />
        <FormAcao
          acao={acaoCadastrarSubunidade}
          botao="Cadastrar"
          rotulos={{ tipo: 'Tipo', codigo: 'Código', nome: 'Nome' }}
        >
          <SelectField
            id="sub-tipo"
            name="tipo"
            rotulo="Tipo"
            defaultValue={tipo}
            opcoes={TIPOS_SUBUNIDADE_TELA.map((x) => ({
              valor: x,
              rotulo: TIPO_SUBUNIDADE_ROTULOS[x].rotulo,
            }))}
          />
          <TextField
            id="sub-codigo"
            name="codigo"
            rotulo="Código"
            placeholder="cc_5010"
            autoComplete="off"
          />
          <TextField id="sub-nome" name="nome" rotulo="Nome" />
        </FormAcao>
      </Secao>
    </div>
  );
}
