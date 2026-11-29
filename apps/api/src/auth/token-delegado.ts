// Token delegado (#99): o agente de IA troca o API_SERVICE_TOKEN por um JWT curto (15 min) com
// a identidade de quem pergunta (papel, escopos, filial e setores do C4). A API aceita esse
// token como Bearer no /mcp e nas rotas normais; nenhuma tabela nova.
// HS256 com chave derivada do API_SERVICE_TOKEN (não usa o segredo direto, como a
// pré-validação das fotos). Trocar o API_SERVICE_TOKEN invalida os tokens emitidos.
import { createHmac, randomUUID } from 'node:crypto';
import { PAPEIS } from '@frota/domain';
import { SignJWT, decodeProtectedHeader, jwtVerify } from 'jose';
import { z } from 'zod';
import type { Autenticado } from './usuario-atual';

/** Validade do token delegado. */
export const VALIDADE_DELEGADO_S = 15 * 60;
/** `typ` do cabeçalho: é por ele que o AuthGuard separa o delegado do token do Logto. */
export const TIPO_DELEGADO = 'frota-delegado+jwt';
const EMISSOR = 'frota-api';
const AUDIENCIA = 'frota-api';

export const chaveDelegado = (segredo: string) =>
  createHmac('sha256', segredo).update('frota:token-delegado:v1').digest();

const claimsSchema = z.object({
  sub: z.uuid(),
  logto_id: z.string().min(1),
  nome: z.string().nullable(),
  papel: z.enum(PAPEIS).nullable(),
  papeis: z.array(z.string()),
  escopos: z.array(z.string()),
  filial_id: z.uuid().nullable(),
  departamento_ids: z.array(z.uuid()),
  condutor_id: z.uuid().nullable(),
});

/** Quem o token representa (sai de `usuarios`, nunca do corpo do pedido). */
export interface Delegacao {
  usuarioId: string;
  logtoId: string;
  nome: string | null;
  papel: Autenticado['papel'];
  papeis: string[];
  escopos: string[];
  filialId: string | null;
  departamentoIds: string[];
  condutorId: string | null;
}

/** Só olha o cabeçalho (sem verificar): é um token delegado? */
export function ehTokenDelegado(token: string): boolean {
  try {
    return decodeProtectedHeader(token).typ === TIPO_DELEGADO;
  } catch {
    return false;
  }
}

export class AssinadorDelegado {
  private readonly chave: Uint8Array;

  constructor(segredo: string) {
    this.chave = chaveDelegado(segredo);
  }

  async assinar(d: Delegacao, agora = new Date()): Promise<{ token: string; expiraEm: Date }> {
    const iat = Math.floor(agora.getTime() / 1000);
    const exp = iat + VALIDADE_DELEGADO_S;
    const token = await new SignJWT({
      logto_id: d.logtoId,
      nome: d.nome,
      papel: d.papel,
      papeis: d.papeis,
      escopos: d.escopos,
      filial_id: d.filialId,
      departamento_ids: d.departamentoIds,
      condutor_id: d.condutorId,
    })
      .setProtectedHeader({ alg: 'HS256', typ: TIPO_DELEGADO })
      .setIssuer(EMISSOR)
      .setAudience(AUDIENCIA)
      .setSubject(d.usuarioId)
      .setJti(randomUUID())
      .setIssuedAt(iat)
      .setExpirationTime(exp)
      .sign(this.chave);
    return { token, expiraEm: new Date(exp * 1000) };
  }

  /** Sessão da pessoa representada. Assinatura, emissor, validade ou claims ruins = erro. */
  async verificar(token: string, agora = new Date()): Promise<Autenticado> {
    const { payload } = await jwtVerify(token, this.chave, {
      algorithms: ['HS256'],
      issuer: EMISSOR,
      audience: AUDIENCIA,
      typ: TIPO_DELEGADO,
      currentDate: agora,
    });
    const c = claimsSchema.parse(payload);
    return {
      tipo: 'pessoa',
      usuarioId: c.sub,
      logtoId: c.logto_id,
      nome: c.nome,
      email: null,
      // a troca da senha temporária é exigência da sessão web; o agente fala pela pessoa
      trocarSenha: false,
      papel: c.papel,
      papeis: c.papeis,
      escopos: c.escopos,
      condutorId: c.condutor_id,
      filialId: c.filial_id,
      departamentoIds: c.departamento_ids,
      delegado: true,
    };
  }
}
