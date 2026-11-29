import { can } from '@frota/auth';
import { EstadoVazio } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  AjustarIntervalo,
  BotaoLiberarCrlv,
  EditarCondutores,
  EnviarCrlv,
  RecusarChecklist,
} from '@/components/veiculos/acoes-ficha';
import { ErroApi } from '@/components/veiculos/estados';
import {
  AbasFicha,
  CabecalhoFicha,
  CartaoCrlv,
  KpisFicha,
} from '@/components/veiculos/ficha-veiculo';
import {
  enviarCrlvAcao,
  liberarCrlvAcao,
  recusarChecklistAcao,
  salvarIntervaloAcao,
  vincularCondutoresAcao,
} from '@/lib/acoes-veiculos';
import { formatarDataHora } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';
import { carregarFicha } from '@/lib/veiculos-api/paginas';

export const metadata: Metadata = { title: 'Ficha do veículo' };
export const dynamic = 'force-dynamic';

export default async function FichaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aba?: string }>;
}) {
  const { sessao, permitido } = await exigirEscopo('veiculos:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê a ficha do veículo." />;

  const [{ id }, { aba }] = await Promise.all([params, searchParams]);
  const podeEditar = can(sessao, 'veiculos:editar');
  const podeEnviar = can(sessao, 'documentos:enviar');
  // a API confere de novo: gestor de filial só no escopo C4 dele
  const podeRecusar = can(sessao, 'checklists:aprovar');
  const r = await carregarFicha(decodeURIComponent(id), { pessoas: podeEditar });
  if (!r.ok) {
    if (r.naoEncontrado) notFound();
    return <ErroApi mensagem={r.erro} href={r.tentarDeNovo} />;
  }
  const { ficha, semana, dados } = r;
  const principal = dados.condutores.find((c) => c.principal)?.pessoaId ?? null;
  const temArquivo = Boolean(ficha.crlv.documento?.sha256);

  return (
    <>
      <Link
        href="/veiculos"
        className="inline-flex min-h-11 items-center text-sm text-primary hover:underline"
      >
        ← Voltar aos veículos
      </Link>
      <CabecalhoFicha ficha={ficha} semana={semana} />
      <KpisFicha
        ficha={ficha}
        semana={semana}
        acaoIntervalo={
          podeEditar ? (
            <AjustarIntervalo
              acao={salvarIntervaloAcao.bind(null, ficha.id, ficha.marca, ficha.modelo)}
              intervaloKm={ficha.revisao.intervaloKm}
              modelo={`${ficha.marca} ${ficha.modelo}`}
            />
          ) : undefined
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <AbasFicha
          ficha={ficha}
          dados={dados}
          aba={aba}
          agora={new Date()}
          editarCondutores={
            podeEditar ? (
              <EditarCondutores
                acao={vincularCondutoresAcao.bind(null, ficha.id)}
                pessoas={r.pessoas.map((p) => ({ id: p.id, nome: p.nome }))}
                selecionados={dados.condutores.map((c) => c.pessoaId)}
                principal={principal}
              />
            ) : undefined
          }
          recusarChecklist={
            podeRecusar
              ? (c) => (
                  <RecusarChecklist
                    acao={recusarChecklistAcao.bind(null, ficha.id, c.id)}
                    resumo={`Checklist de ${formatarDataHora(c.realizadoEm)} · ${c.condutorNome ?? 'condutor'} · ${ficha.placa}`}
                  />
                )
              : undefined
          }
        />
        <CartaoCrlv
          ficha={ficha}
          acoes={
            <div className="flex flex-col gap-2">
              {podeEnviar && (
                <EnviarCrlv
                  acao={enviarCrlvAcao.bind(null, ficha.id)}
                  vencimento={ficha.crlv.vencimento}
                />
              )}
              {podeEditar && temArquivo && (
                <BotaoLiberarCrlv
                  acao={liberarCrlvAcao.bind(null, ficha.id, ficha.crlv.situacao !== 'liberado')}
                  liberado={ficha.crlv.situacao === 'liberado'}
                />
              )}
            </div>
          }
        />
      </div>
    </>
  );
}
