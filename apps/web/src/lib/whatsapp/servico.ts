// Regras dos Route Handlers de /api/whatsapp/*: sessão + papel no servidor, adaptador e
// respostas JSON sem segredo. Os route.ts só chamam estas funções.
import { podeGerirWhatsapp, type Sessao } from '../sessao';
import { ConfigWhatsappError, escolherAdaptador, type AdaptadorWhatsapp } from './adaptador';
import { EvolutionErro } from './evolution';

export type Acao = 'status' | 'conectar' | 'desconectar';

export async function executarAcaoWhatsapp(
  acao: Acao,
  sessao: Sessao | null,
  criarAdaptador: () => AdaptadorWhatsapp = () => escolherAdaptador(),
): Promise<Response> {
  if (!sessao) return Response.json({ erro: 'Entre para continuar.' }, { status: 401 });
  if (!podeGerirWhatsapp(sessao))
    return Response.json(
      { erro: 'Só Administrador de TI e Gestão de frota podem gerir o WhatsApp.' },
      { status: 403 },
    );
  try {
    const adaptador = criarAdaptador();
    if (acao === 'conectar') {
      const qr = await adaptador.gerarQr();
      return Response.json({ status: await adaptador.status(), qr });
    }
    if (acao === 'desconectar') await adaptador.desconectar();
    return Response.json({ status: await adaptador.status() });
  } catch (error) {
    if (error instanceof ConfigWhatsappError || error instanceof EvolutionErro)
      return Response.json({ erro: error.message }, { status: 502 });
    console.error('[whatsapp]', error instanceof Error ? error.message : error);
    return Response.json({ erro: 'Falha inesperada ao falar com o WhatsApp.' }, { status: 500 });
  }
}
