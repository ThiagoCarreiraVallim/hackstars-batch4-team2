import { DEPARTAMENTOS, VEICULO_SITUACOES } from '@frota/domain';
import {
  AvisoSimulado,
  Button,
  Secao,
  DataTable,
  EstadoVazio,
  OrigemBadge,
  PaginaCabecalho,
  SelectField,
  StatusBadge,
  TextField,
  buttonVariants,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  CONTRATOS_WEB,
  CONTRATO_ROTULOS,
  EMPRESAS_GRUPO,
  SITUACAO_ROTULOS,
  USO_ROTULOS,
  listarFiliais,
  listarVeiculos,
  type VeiculoResumo,
} from '@/lib/dados';
import { formatarAno, formatarKm, formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Veículos' };
export const dynamic = 'force-dynamic';

const DEPTO_ROTULOS: Record<string, string> = {
  servicos: 'Serviços',
  comercial: 'Comercial',
  pecas: 'Peças',
  administrativo: 'Administrativo',
  oficina: 'Oficina',
  corporativo: 'Corporativo',
  estoque: 'Estoque',
  consorcio: 'Consórcio',
};

export default async function VeiculosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { permitido } = await exigirEscopo('veiculos:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê veículos." />;

  const filtro = await searchParams;
  const [filiais, veiculos] = await Promise.all([listarFiliais(), listarVeiculos(filtro)]);
  const todas = { valor: '', rotulo: 'Todas' };

  return (
    <>
      <PaginaCabecalho
        titulo="Veículos"
        subtitulo={`${veiculos.length} de 130 veículos · 3 empresas do grupo · próprios e locados`}
        acoes={<AvisoSimulado />}
      />
      <Secao>
        <form method="get" className="grid gap-4 md:grid-cols-4 md:items-end 2xl:grid-cols-8">
          <TextField
            id="busca"
            name="busca"
            rotulo="Buscar"
            placeholder="Placa, modelo ou condutor"
            defaultValue={filtro.busca}
          />
          <SelectField
            id="empresa"
            name="empresa"
            rotulo="Empresa do grupo"
            defaultValue={filtro.empresa ?? ''}
            opcoes={[todas, ...EMPRESAS_GRUPO.map((e) => ({ valor: e.id, rotulo: e.nome }))]}
          />
          <SelectField
            id="filialId"
            name="filialId"
            rotulo="Filial"
            defaultValue={filtro.filialId ?? ''}
            opcoes={[
              todas,
              ...filiais
                .filter((f) => !filtro.empresa || f.empresa === filtro.empresa)
                .map((f) => ({ valor: f.id, rotulo: `${f.cidade} (${f.veiculos})` })),
            ]}
          />
          <SelectField
            id="departamento"
            name="departamento"
            rotulo="Departamento"
            defaultValue={filtro.departamento ?? ''}
            opcoes={[todas, ...DEPARTAMENTOS.map((d) => ({ valor: d, rotulo: DEPTO_ROTULOS[d]! }))]}
          />
          <SelectField
            id="situacao"
            name="situacao"
            rotulo="Situação"
            defaultValue={filtro.situacao ?? ''}
            opcoes={[
              todas,
              ...VEICULO_SITUACOES.map((s) => ({ valor: s, rotulo: SITUACAO_ROTULOS[s].rotulo })),
            ]}
          />
          <SelectField
            id="contrato"
            name="contrato"
            rotulo="Contrato"
            defaultValue={filtro.contrato ?? ''}
            opcoes={[
              todas,
              ...CONTRATOS_WEB.map((c) => ({ valor: c, rotulo: CONTRATO_ROTULOS[c] })),
            ]}
          />
          <SelectField
            id="uso"
            name="uso"
            rotulo="Uso"
            defaultValue={filtro.uso ?? ''}
            opcoes={[
              todas,
              { valor: 'individual', rotulo: USO_ROTULOS.individual },
              { valor: 'coletivo', rotulo: 'Uso coletivo' },
            ]}
          />
          <div className="flex gap-2">
            <Button type="submit">Filtrar</Button>
            <Link href="/veiculos" className={buttonVariants({ variant: 'outline' })}>
              Limpar
            </Link>
          </div>
        </form>
      </Secao>
      <Secao className="p-2">
        <DataTable<VeiculoResumo>
          legenda="Lista de veículos"
          linhas={veiculos}
          chaveLinha={(v) => v.id}
          vazio="Nenhum veículo com esses filtros."
          colunas={[
            {
              chave: 'placa',
              titulo: 'Placa',
              render: (v) => (
                <Link
                  href={`/veiculos/${v.placa}`}
                  className="inline-flex min-h-11 items-center font-bold text-primary hover:underline"
                >
                  {formatarPlaca(v.placa)}
                </Link>
              ),
            },
            {
              chave: 'modelo',
              titulo: 'Modelo',
              render: (v) => `${v.marca} ${v.modelo} · ${formatarAno(v.ano)}`,
            },
            {
              chave: 'filial',
              titulo: 'Empresa · filial',
              render: (v) => (
                <span className="flex flex-col">
                  <span>{v.filial}</span>
                  <span className="text-xs text-muted-foreground">{v.empresaNome}</span>
                </span>
              ),
            },
            {
              chave: 'depto',
              titulo: 'Depto · subunidade Prime',
              render: (v) => (
                <span className="flex flex-col">
                  <span>{v.departamentoNome}</span>
                  <span className="text-xs text-muted-foreground">{v.prime.subunidade}</span>
                </span>
              ),
            },
            { chave: 'contrato', titulo: 'Contrato', render: (v) => CONTRATO_ROTULOS[v.contrato] },
            {
              chave: 'condutor',
              titulo: 'Condutor',
              render: (v) =>
                v.condutor ?? <StatusBadge tom="info">{USO_ROTULOS.coletivo}</StatusBadge>,
            },
            {
              chave: 'situacao',
              titulo: 'Situação',
              render: (v) => (
                <StatusBadge tom={SITUACAO_ROTULOS[v.situacao].tom}>
                  {SITUACAO_ROTULOS[v.situacao].rotulo}
                </StatusBadge>
              ),
            },
            {
              chave: 'km',
              titulo: 'Km atual',
              alinhar: 'direita',
              render: (v) => formatarKm(v.kmAtual),
            },
          ]}
        />
      </Secao>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        Km atual: <OrigemBadge origem="prime" atualizado="há 12 min" /> e{' '}
        <OrigemBadge origem="mobi7" atualizado="hoje 06:00" />
      </p>
    </>
  );
}
