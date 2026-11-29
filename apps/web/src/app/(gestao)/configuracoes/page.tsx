import {
  AvisoSimulado,
  Secao,
  SecaoCabecalho,
  DataTable,
  EstadoVazio,
  PaginaCabecalho,
  SelectField,
  AbasNav,
  TextField,
  cx,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormAcao } from '@/components/form-acao';
import { acaoCadastrarSubunidade, acaoSalvarRegras } from '@/lib/acoes-gestao';
import {
  COMBUSTIVEIS,
  TIPOS_SUBUNIDADE,
  TIPO_SUBUNIDADE_ROTULOS,
  listarSubunidades,
  obterRegrasAbastecimento,
  type Subunidade,
} from '@/lib/dados';
import { formatarDataHora } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';
import { podeGerirWhatsapp } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Configurações' };
export const dynamic = 'force-dynamic';

const COMBUSTIVEL_ROTULOS = { etanol: 'Etanol', gasolina: 'Gasolina', diesel: 'Diesel' } as const;

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string; tipo?: string }>;
}) {
  const { sessao, permitido } = await exigirEscopo('veiculos:editar');
  if (!permitido) {
    if (podeGerirWhatsapp(sessao)) redirect('/configuracoes/whatsapp');
    return (
      <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não altera as configurações." />
    );
  }
  const { aba: a, tipo: t } = await searchParams;
  const aba = a === 'subunidades' ? 'subunidades' : 'regras';
  const tipo = TIPOS_SUBUNIDADE.find((x) => x === t) ?? 'centro_custo';
  const [regras, subunidades] = await Promise.all([
    obterRegrasAbastecimento(),
    listarSubunidades(),
  ]);
  const lista = subunidades.filter((s) => s.tipo === tipo);

  return (
    <>
      <PaginaCabecalho
        titulo="Configurações"
        subtitulo="A gestão de frota muda regras e cadastros aqui, sem novo deploy."
        acoes={<AvisoSimulado />}
      />
      <AbasNav
        rotulo="Seções de configurações"
        ativo={aba}
        Link={Link as LinkComponent}
        itens={[
          { id: 'regras', rotulo: 'Regras de abastecimento', href: '/configuracoes' },
          { id: 'subunidades', rotulo: 'Subunidades', href: '/configuracoes?aba=subunidades' },
          ...(podeGerirWhatsapp(sessao)
            ? [{ id: 'whatsapp', rotulo: 'WhatsApp', href: '/configuracoes/whatsapp' }]
            : []),
        ]}
      />

      {aba === 'regras' && (
        <Secao>
          <SecaoCabecalho
            titulo="Abastecimento fora do normal · F14"
            descricao={`Fora destas regras, o abastecimento vira alerta de divergência para a gestão confirmar. Última alteração: ${regras.atualizadoPor}, ${formatarDataHora(regras.atualizadoEm)}.`}
          />
          <FormAcao
            acao={acaoSalvarRegras}
            botao="Salvar regras"
            rotulos={{
              janela: 'Janela de horário',
              intervalo: 'Intervalo mínimo',
              maximoDia: 'Abastecimentos por dia',
              etanol: 'Faixa do etanol',
              gasolina: 'Faixa da gasolina',
              diesel: 'Faixa do diesel',
              ...Object.fromEntries(
                regras.tanques.map((t) => [`tanque:${t.modelo}`, `Tanque do ${t.modelo}`]),
              ),
            }}
          >
            <fieldset className="grid gap-4 md:grid-cols-4">
              <legend className="mb-2 font-semibold text-ink">
                Quando pode abastecer (horário de Cuiabá)
              </legend>
              <TextField
                id="janelaInicio"
                name="janelaInicio"
                rotulo="Das"
                type="time"
                defaultValue={regras.janela.inicio}
              />
              <TextField
                id="janelaFim"
                name="janelaFim"
                rotulo="Até"
                type="time"
                defaultValue={regras.janela.fim}
              />
              <TextField
                id="intervalo"
                name="intervalo"
                rotulo="Intervalo mínimo (min)"
                inputMode="numeric"
                defaultValue={String(regras.intervaloMinimoMin)}
              />
              <TextField
                id="maximoDia"
                name="maximoDia"
                rotulo="Máximo por dia"
                inputMode="numeric"
                defaultValue={String(regras.maximoPorDia)}
              />
            </fieldset>
            <fieldset className="grid gap-4 md:grid-cols-3">
              <legend className="mb-2 font-semibold text-ink">Média esperada (km/l)</legend>
              {COMBUSTIVEIS.map((c) => (
                <div key={c} className="grid grid-cols-2 gap-2">
                  <TextField
                    id={`${c}Min`}
                    name={`${c}Min`}
                    rotulo={`${COMBUSTIVEL_ROTULOS[c]} · mín.`}
                    inputMode="decimal"
                    defaultValue={String(regras.faixasKmPorLitro[c].min)}
                  />
                  <TextField
                    id={`${c}Max`}
                    name={`${c}Max`}
                    rotulo="máx."
                    inputMode="decimal"
                    defaultValue={String(regras.faixasKmPorLitro[c].max)}
                  />
                </div>
              ))}
            </fieldset>
            <fieldset className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              <legend className="mb-2 font-semibold text-ink">
                Capacidade do tanque por modelo (litros acima disso = suspeito)
              </legend>
              {regras.tanques.map((t) => (
                <TextField
                  key={t.modelo}
                  id={`tanque-${t.modelo}`}
                  name={`tanque:${t.modelo}`}
                  rotulo={`${t.modelo} (L)`}
                  inputMode="numeric"
                  defaultValue={String(t.litros)}
                />
              ))}
            </fieldset>
          </FormAcao>
        </Secao>
      )}

      {aba === 'subunidades' && (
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
                  {TIPO_SUBUNIDADE_ROTULOS[x].plural} ·{' '}
                  {subunidades.filter((s) => s.tipo === x).length}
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
              acao={acaoCadastrarSubunidade}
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
      )}
    </>
  );
}
