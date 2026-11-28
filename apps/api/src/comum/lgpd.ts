// R1 (LGPD): CPF e CNH saem mascarados por padrão em toda resposta da API.
// Sem máscara só com o escopo `dados_pessoais:ler` (TODO: ligar ao can() de @frota/auth
// quando houver RBAC; hoje nenhuma rota devolve sem máscara).
import { mascararCnh, mascararCpf } from '@frota/domain';

export interface ComDadosPessoais {
  cpf?: string | null;
  cnh?: string | null;
}

export function mascararDadosPessoais<T extends ComDadosPessoais>(registro: T): T {
  return {
    ...registro,
    ...(registro.cpf != null && { cpf: mascararCpf(registro.cpf) }),
    ...(registro.cnh != null && { cnh: mascararCnh(registro.cnh) }),
  };
}
