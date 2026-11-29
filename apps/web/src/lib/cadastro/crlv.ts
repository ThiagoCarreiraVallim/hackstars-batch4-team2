// "Baixar CRLV" (linha do veículo no /cadastro e ficha): o Route Handler repassa o arquivo da
// API (GET /veiculos/:id/crlv/arquivo, que confere a permissão e audita o download).
import { ApiError, type CadastroApi } from './api';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Aceita o id ou a placa (a ficha usa a placa na URL). */
export async function baixarCrlv(idOuPlaca: string, api: CadastroApi): Promise<Response> {
  try {
    const id = UUID.test(idOuPlaca) ? idOuPlaca : await api.idPorPlaca(idOuPlaca);
    const res = await api.crlv(id);
    return new Response(res.body, {
      status: 200,
      headers: {
        'content-type': res.headers.get('content-type') ?? 'application/pdf',
        'content-disposition': res.headers.get('content-disposition') ?? 'attachment',
        'cache-control': 'no-store',
      },
    });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 502;
    const mensagem = e instanceof ApiError ? e.message : 'Não foi possível baixar o CRLV.';
    return new Response(mensagem, {
      status,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
}
