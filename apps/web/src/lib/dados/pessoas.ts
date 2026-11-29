// Ficha da pessoa (cadastro único, escopo atual): o telefone é a chave de entrada no WhatsApp
// e no ERP, e cada pessoa pode ter mais de um, com um principal. Mock no formato da API:
// GET /pessoas/:id responde em snake_case; a resposta passa pelo schema zod e vira camelCase.
// Telefones e documentos SIMULADOS. CPF, CNH e telefone saem mascarados sem
// `dados_pessoais:ler` (LGPD, R1).
import { mascararCnh } from '@frota/domain';
import { z } from 'zod';
import { exibirCpf } from '../formatar';
import { obterCadastroCondutor } from './veiculos';

/** Telefone em E.164 do Brasil: +55 DDD 9XXXXXXXX. */
const telefoneE164 = z.string().regex(/^\+55\d{2}9\d{8}$/, 'Telefone inválido');

export const pessoaRespostaSchema = z
  .object({
    id: z.string().min(1),
    nome: z.string().min(1),
    filial: z.string().nullable(),
    papel: z.string(),
    /** null = cadastro sem CPF (acontece no Prime). */
    cpf: z
      .string()
      .regex(/^\d{11}$/)
      .nullable(),
    cnh: z.string().regex(/^\d{11}$/),
    cnh_validade: z.coerce.date().nullable(),
    telefones: z
      .array(
        z.object({
          numero: telefoneE164,
          rotulo: z.string(),
          principal: z.boolean(),
          whatsapp: z.boolean(),
        }),
      )
      .min(1, 'A pessoa precisa de pelo menos um telefone'),
    veiculo_atual: z.string().nullable(),
    simulado: z.literal(true),
  })
  .refine((p) => p.telefones.filter((t) => t.principal).length === 1, {
    message: 'Exatamente um telefone deve ser o principal',
    path: ['telefones'],
  });
export type PessoaResposta = z.input<typeof pessoaRespostaSchema>;

export interface TelefonePessoa {
  /** Formatado para a tela, mascarado sem permissão. */
  numero: string;
  rotulo: string;
  principal: boolean;
  whatsapp: boolean;
}

export interface FichaPessoa {
  id: string;
  nome: string;
  filial: string | null;
  papel: string;
  /** Mascarado sem permissão; `sem CPF` quando o cadastro não tem. */
  cpf: string;
  cnh: string;
  cnhValidade: Date | null;
  /** Principal primeiro. */
  telefones: TelefonePessoa[];
  veiculoAtual: string | null;
  dadosVisiveis: boolean;
  simulado: true;
}

/** "+5566999124821" → "(66) 99912-4821". */
export function formatarTelefone(e164: string): string {
  const d = e164.replace(/^\+55/, '');
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** "+5566999124821" → "(66) 9••••-4821": mantém DDD, o 9 e os 4 últimos dígitos. */
export function mascararTelefone(e164: string): string {
  const d = e164.replace(/^\+55/, '');
  return `(${d.slice(0, 2)}) ${d[2]}••••-${d.slice(7)}`;
}

export function lerPessoa(resposta: unknown, verDadosPessoais: boolean): FichaPessoa {
  const r = pessoaRespostaSchema.parse(resposta);
  return {
    id: r.id,
    nome: r.nome,
    filial: r.filial,
    papel: r.papel,
    cpf: exibirCpf(r.cpf, verDadosPessoais),
    cnh: verDadosPessoais ? r.cnh : mascararCnh(r.cnh),
    cnhValidade: r.cnh_validade,
    telefones: [...r.telefones]
      .sort((a, b) => Number(b.principal) - Number(a.principal))
      .map((t) => ({
        numero: verDadosPessoais ? formatarTelefone(t.numero) : mascararTelefone(t.numero),
        rotulo: t.rotulo,
        principal: t.principal,
        whatsapp: t.whatsapp,
      })),
    veiculoAtual: r.veiculo_atual,
    dadosVisiveis: verDadosPessoais,
    simulado: true,
  };
}

/** Telefones SIMULADOS e estáveis a partir do id (1 a 3 por pessoa). */
function telefonesSimulados(id: string, ddd: string): PessoaResposta['telefones'] {
  const digitos = id.replace(/\D/g, '').padEnd(24, '7');
  const quantos = (Number(digitos[0]) % 3) + 1;
  const rotulos = ['Celular', 'Celular da empresa', 'Recado'];
  return Array.from({ length: quantos }, (_, i) => ({
    numero: `+55${ddd}9${digitos.slice(i * 8, i * 8 + 8)}`,
    rotulo: rotulos[i]!,
    principal: i === 0,
    whatsapp: i < 2,
  }));
}

/** Resposta SIMULADA da API para GET /pessoas/:id (null = 404). */
export async function respostaPessoa(id: string): Promise<PessoaResposta | null> {
  const c = await obterCadastroCondutor(id);
  if (!c) return null;
  const ddd = c.filial === 'Cuiabá' || c.filial === 'Rondonópolis' ? '65' : '66';
  const telefones = telefonesSimulados(id, ddd);
  // A pessoa da demo (João, Sinop) tem dois números, com o pessoal como principal.
  if (c.placa === 'QBX4F21')
    telefones.splice(
      0,
      telefones.length,
      ...[
        { numero: '+5566999124821', rotulo: 'Celular', principal: true, whatsapp: true },
        {
          numero: '+5566984410377',
          rotulo: 'Celular da empresa',
          principal: false,
          whatsapp: true,
        },
      ],
    );
  return {
    id: c.condutor.id,
    nome: c.condutor.nome,
    filial: c.filial,
    papel: 'Condutor',
    cpf: c.condutor.cpf,
    cnh: c.condutor.cnh,
    cnh_validade: c.condutor.cnhValidade?.toISOString() ?? null,
    telefones,
    veiculo_atual: c.placa,
    simulado: true,
  };
}

/** GET /pessoas/:id. */
export async function obterPessoa(
  id: string,
  { verDadosPessoais = false }: { verDadosPessoais?: boolean } = {},
): Promise<FichaPessoa | null> {
  const r = await respostaPessoa(id);
  return r ? lerPessoa(r, verDadosPessoais) : null;
}
