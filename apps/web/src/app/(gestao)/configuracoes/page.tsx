import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  PaginaCabecalho,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  buttonVariants,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChecklistEditor } from '@/components/configuracoes/checklist-editor';
import { RegrasEspecificas } from '@/components/configuracoes/regras-especificas';
import { RegrasForm } from '@/components/configuracoes/regras-form';
import { Subunidades } from '@/components/configuracoes/subunidades';
import { TanquesCard } from '@/components/configuracoes/tanques-card';
import { EstadoErro } from '@/components/metas/estado-erro';
import { acaoCadastrarSubunidade } from '@/lib/acoes-gestao';
import { salvarChecklistAcao, salvarRegrasAcao, salvarTanqueAcao } from '@/lib/configuracoes/acoes';
import { obterConfiguracoesApi } from '@/lib/configuracoes/cliente';
import {
  carregarTelaConfiguracoes,
  lerAba,
  type BuscaConfiguracoes,
} from '@/lib/configuracoes/tela';
import { TIPOS_SUBUNIDADE, listarSubunidades } from '@/lib/dados';
import { exigirEscopo } from '@/lib/permissao';
import { podeGerirWhatsapp } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Regras e checklist' };
export const dynamic = 'force-dynamic';

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<BuscaConfiguracoes>;
}) {
  const { sessao, permitido } = await exigirEscopo('veiculos:editar');
  if (!permitido) {
    if (podeGerirWhatsapp(sessao)) redirect('/configuracoes/whatsapp');
    return (
      <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não altera as configurações." />
    );
  }
  const busca = await searchParams;
  const aba = lerAba(busca.aba);
  const tipo = TIPOS_SUBUNIDADE.find((x) => x === busca.tipo) ?? 'centro_custo';
  const [tela, subunidades] = await Promise.all([
    carregarTelaConfiguracoes(obterConfiguracoesApi('pagina'), busca),
    listarSubunidades(),
  ]);
  const { regras, tanques, checklist } = tela;

  return (
    <>
      <PaginaCabecalho
        titulo="Regras e checklist"
        subtitulo="Regras de abastecimento e checklist padrão do grupo."
        acoes={
          podeGerirWhatsapp(sessao) && (
            <Link href="/configuracoes/whatsapp" className={buttonVariants({ variant: 'outline' })}>
              WhatsApp
            </Link>
          )
        }
      />
      <Tabs defaultValue={aba} className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="regras">Regras de abastecimento</TabsTrigger>
          <TabsTrigger value="checklist">Checklist</TabsTrigger>
          <TabsTrigger value="subunidades">Subunidades</TabsTrigger>
        </TabsList>

        <TabsContent value="regras" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Regras de abastecimento</CardTitle>
              <CardDescription>Valem para todas as filiais sem regra própria.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {!regras.ok ? (
                <EstadoErro href="/configuracoes?aba=regras" detalhe={regras.erro} />
              ) : !regras.dados.geral ? (
                <EstadoVazio
                  titulo="Sem regra geral ativa"
                  descricao="Cadastre a regra geral pela API (POST /regras-abastecimento)."
                />
              ) : (
                <RegrasForm regra={regras.dados.geral} acao={salvarRegrasAcao} />
              )}
              {regras.ok && (
                <div className="flex flex-col gap-2">
                  <h3 className="font-semibold text-ink">Regras específicas</h3>
                  <RegrasEspecificas regras={regras.dados.especificas} />
                </div>
              )}
            </CardContent>
          </Card>
          {tanques.ok ? (
            <TanquesCard lista={tanques.dados} acao={salvarTanqueAcao} />
          ) : (
            <EstadoErro href="/configuracoes?aba=regras" detalhe={tanques.erro} />
          )}
        </TabsContent>

        <TabsContent value="checklist">
          <Card>
            <CardHeader>
              <CardTitle>Checklist semanal (padrão do grupo)</CardTitle>
              <CardDescription>
                Só o Gestor de Frota muda o checklist. O condutor vê a mudança no próximo checklist.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!checklist.ok ? (
                <EstadoErro href="/configuracoes?aba=checklist" detalhe={checklist.erro} />
              ) : !checklist.dados.modelo ? (
                <EstadoVazio
                  titulo="Sem modelo de checklist ativo"
                  descricao="Rode o seed ou cadastre o modelo padrão."
                />
              ) : (
                <ChecklistEditor
                  key={checklist.dados.modelo.id}
                  modelo={checklist.dados.modelo}
                  versoes={checklist.dados.versoes}
                  acao={salvarChecklistAcao}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subunidades">
          <Subunidades subunidades={subunidades} tipo={tipo} acao={acaoCadastrarSubunidade} />
        </TabsContent>
      </Tabs>
    </>
  );
}
