import { can } from '@frota/auth';
import {
  Secao,
  SecaoCabecalho,
  EstadoVazio,
  PaginaCabecalho,
  AbasNav,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { WhatsappConexao } from '@/components/whatsapp-conexao';
import { obterSessao, podeGerirWhatsapp } from '@/lib/sessao';
import { escolherAdaptador, type StatusWhatsapp } from '@/lib/whatsapp/adaptador';

export const metadata: Metadata = { title: 'Configurações · WhatsApp' };
export const dynamic = 'force-dynamic';

export default async function WhatsappPage() {
  const sessao = await obterSessao();
  // checagem no servidor: a rota /api/whatsapp/* também confere o papel
  if (!podeGerirWhatsapp(sessao))
    return (
      <EstadoVazio
        titulo="Sem permissão"
        descricao="Só Administrador de TI e Gestão de frota podem conectar o WhatsApp do agente."
      />
    );

  let inicial: StatusWhatsapp | null = null;
  let erro: string | null = null;
  try {
    inicial = await escolherAdaptador().status();
  } catch (e) {
    erro = (e as Error).message;
  }

  return (
    <>
      <PaginaCabecalho titulo="Configurações" subtitulo="Integrações e canais do Frota 360" />
      <AbasNav
        rotulo="Seções de configurações"
        ativo="whatsapp"
        Link={Link as LinkComponent}
        itens={[
          ...(can(sessao, 'veiculos:editar')
            ? [
                { id: 'regras', rotulo: 'Regras de abastecimento', href: '/configuracoes' },
                {
                  id: 'subunidades',
                  rotulo: 'Subunidades',
                  href: '/configuracoes?aba=subunidades',
                },
              ]
            : []),
          { id: 'whatsapp', rotulo: 'WhatsApp', href: '/configuracoes/whatsapp' },
        ]}
      />
      <Secao>
        <SecaoCabecalho
          titulo="Número do agente de WhatsApp"
          descricao="Conecte o número que envia os avisos de checklist e recebe chamados dos condutores (Evolution API v2)."
        />
        <WhatsappConexao inicial={inicial} erroInicial={erro} />
      </Secao>
    </>
  );
}
