// Entidades do domínio como schemas zod (validação na borda, R7) + tipos inferidos.
// O schema do banco (@frota/db) espelha estes enums; um teste lá garante que não divergem.
import { z } from 'zod';
import { PLACA_REGEX, normalizarPlaca } from './placa';

const id = z.uuid();
const dataHora = z.coerce.date();

/** locacao_americas = Locação das Américas, o tipo mais comum na planilha do cliente. */
export const CONTRATO_TIPOS = ['proprio', 'localiza', 'transamerica', 'locacao_americas'] as const;
export const VEICULO_SITUACOES = [
  'ativo',
  'manutencao',
  'bloqueado',
  'inativo',
  'sinistrado',
] as const;
/**
 * Códigos de departamento conhecidos das planilhas (Cidade - Departamento) e do Prime, usados
 * pelos importadores. A tabela `departamentos` é editável (C4): o cliente cria e renomeia
 * setores, então um código no banco não precisa estar nesta lista.
 */
export const DEPARTAMENTOS = [
  'servicos',
  'comercial',
  'pecas',
  'administrativo',
  'oficina',
  'corporativo',
  'estoque',
  'consorcio',
] as const;
/** Empresas do grupo (cada filial e veículo pertence a uma). */
export const EMPRESAS = ['amazonia', 'araguaia', 'tratormaq'] as const;
export const VEICULO_USOS = ['individual', 'coletivo'] as const;
export const VEICULO_TIPOS = ['carro', 'caminhonete', 'caminhao', 'moto'] as const;
export const CHAMADO_STATUS = [
  'aberto',
  'em_andamento',
  'aguardando',
  'resolvido',
  'cancelado',
] as const;
export const PRIORIDADES = ['baixa', 'media', 'alta', 'critica'] as const;
/** Tipo de evidência anexada a um chamado (C5). */
export const EVIDENCIA_TIPOS = ['foto', 'video', 'documento'] as const;
export const MANUTENCAO_TIPOS = [
  'preventiva',
  'corretiva',
  'revisao',
  'pneus',
  'sinistro',
] as const;
export const MULTA_STATUS = [
  'recebida',
  'condutor_identificado',
  'em_recurso',
  'paga',
  'cancelada',
] as const;
export const DOCUMENTO_TIPOS = [
  'crlv',
  'ipva',
  'licenciamento',
  'seguro',
  'fatura',
  'nota_fiscal',
  'outro',
  'cnh',
] as const;
/**
 * Os 4 níveis de acesso (#127; espelha ROLES de @frota/auth, teste de paridade em apps/api):
 * Operacional, Gestor de departamento, Gestor de frota e Diretoria.
 */
export const PAPEIS = ['condutor', 'gestor_filial', 'gestao_frota', 'diretoria'] as const;
/** Papéis extintos no #127 (espelha PAPEIS_LEGADOS de @frota/auth). Só no enum do banco. */
export const PAPEIS_LEGADOS = ['financeiro', 'prestador', 'admin_ti'] as const;
/** Valores do enum `papel` do banco: os níveis e os legados, que ficam sem uso. */
export const PAPEIS_BANCO = [...PAPEIS, ...PAPEIS_LEGADOS] as const;
/** De onde veio o registro. `whatsapp`, `formulario` e `web` são os canais do agente. */
export const ORIGENS = [
  'whatsapp',
  'formulario',
  'web',
  'pwa',
  'prime',
  'importacao',
  'sistema',
] as const;
export const COMBUSTIVEIS = ['gasolina', 'etanol', 'diesel', 'flex'] as const;
export const CARTAO_STATUS = ['liberado', 'bloqueado'] as const;
export const ABASTECIMENTO_STATUS = ['aprovado', 'recusado'] as const;
/** OS do atendimento no WhatsApp (F08). */
export const ATENDIMENTO_SITUACOES = [
  'aberto',
  'em_andamento',
  'encaminhado',
  'resolvido',
] as const;
/** Nível do tanque na Parte B do checklist: reserva, 1/4, 1/2, 3/4, cheio. */
export const NIVEIS_COMBUSTIVEL = ['R', '1/4', '1/2', '3/4', 'C'] as const;
export const UTILIZACAO_TIPOS = ['saida', 'retorno'] as const;
export const KM_FONTES = [
  'texto',
  'foto',
  'checklist',
  'abastecimento',
  'rastreador',
  'manual',
] as const;
export const CHECKLIST_CATEGORIAS = ['obrigatorio', 'situacional'] as const;
export const CHECKLIST_ITEM_TIPOS = [
  'ok_nok',
  'sim_nao',
  'texto',
  'numero',
  'nivel',
  'foto',
  'assinatura',
] as const;
/** Conferência automática da foto (F03). `alerta` = aceita, mas a gestão confere. */
export const VALIDACAO_IA_SITUACOES = ['pendente', 'aprovada', 'alerta', 'recusada'] as const;
/** R10/F15: nada vira registro oficial sem a revisão de uma pessoa. */
export const REVISAO_SITUACOES = ['pendente', 'aprovado', 'recusado'] as const;
/**
 * F04/C2: como o checklist semanal entrou em relação ao prazo (sexta 17h). Fora do prazo fica
 * `em_aprovacao` e vira `aprovado_automatico` em 10 min (ou `aprovado_gestor` antes disso).
 * Independe da revisão R10 (`REVISAO_SITUACOES`). `recusado` = a gestão invalidou o checklist
 * (fica no histórico, mas não conta como entrega nem como último checklist).
 */
export const CHECKLIST_PRAZO_SITUACOES = [
  'no_prazo',
  'em_aprovacao',
  'aprovado_automatico',
  'aprovado_gestor',
  'recusado',
] as const;
/** F04/C2: status do checklist semanal de um veículo, calculado na hora da leitura. */
export const CHECKLIST_SEMANA_STATUS = [
  'entregue',
  'pendente',
  'vence_24h',
  'em_aprovacao',
  'bloqueado',
] as const;
/**
 * F01 (#45): empréstimo de veículo entre departamentos. O gestor do setor pede, o Gestor de
 * Frota autoriza, o setor dono faz o checklist de saída e quem pegou, o de devolução.
 */
export const EMPRESTIMO_SITUACOES = [
  'solicitado',
  'recusado',
  'saida_pendente',
  'emprestado',
  'devolucao_pendente',
  'devolvido',
  'cancelado',
] as const;
export type EmprestimoSituacao = (typeof EMPRESTIMO_SITUACOES)[number];
/** Rótulos das situações do empréstimo (EST do protótipo). */
export const EMPRESTIMO_SITUACAO_ROTULOS: Record<EmprestimoSituacao, string> = {
  solicitado: 'Aguardando autorização',
  recusado: 'Recusado',
  saida_pendente: 'Checklist de saída pendente',
  emprestado: 'Emprestado',
  devolucao_pendente: 'Checklist de devolução pendente',
  devolvido: 'Devolvido',
  cancelado: 'Cancelado',
};
/**
 * #104: resumos agendados que o gestor assina para receber pelo WhatsApp (tabela
 * `agente_assinaturas`). Agenda e período em `regras/resumos-agendados.ts`.
 */
export const TIPOS_RESUMO = ['semanal_filial', 'mensal_diretoria', 'diario_bloqueios'] as const;
export type TipoResumo = (typeof TIPOS_RESUMO)[number];
export const SUBUNIDADE_TIPOS = [
  'regional',
  'filial',
  'departamento',
  'centro_custo',
  'outro',
] as const;
export const ORDEM_SERVICO_TIPOS = ['manutencao', 'servico_cliente', 'vistoria', 'outro'] as const;
export const ORDEM_SERVICO_SITUACOES = [
  'aberta',
  'em_execucao',
  'aguardando_peca',
  'concluida',
  'cancelada',
] as const;
export const REGRA_ESCOPOS = ['geral', 'filial', 'veiculo'] as const;
export const IMPORTACAO_FONTES = [
  'prime',
  'mobi7',
  'sigasul',
  'localiza',
  'transamerica',
  'multas',
  'outro',
  'planilha_frota',
  'planilha_orcamento',
  'planilha_pessoas',
  'planilha_unidades',
] as const;
export const IMPORTACAO_SITUACOES = ['recebida', 'validada', 'importada', 'falhou'] as const;
export const FECHAMENTO_SITUACOES = [
  'coletando',
  'em_revisao',
  'pronto',
  'assinado',
  'enviado',
] as const;
export const CARTAO_ACOES = ['bloquear', 'liberar'] as const;
/** Linhas de custo da frota no orçamento (planilha Custo Operacional). */
export const ORCAMENTO_CATEGORIAS = [
  'combustivel_gasolina',
  'combustivel_etanol',
  'combustivel_diesel',
  'oleo_lubrificantes',
  'arla',
  'locacao_automovel',
  'locacao_caminhao',
  'locacao_manutencao_multa',
  'rastreador',
  /** Manutenção da frota própria (planilha de custo operacional). */
  'manutencao_frota',
] as const;
/** Quem lança o valor: cartão Prime (gestão de frota), financeiro local ou locadora. */
export const ORCAMENTO_ORIGENS = ['cartao_prime', 'financeiro_local', 'locadora'] as const;
/**
 * De onde veio o dado, além do booleano `simulado`: cadastro feito no sistema (tela, API,
 * agente), seed simulado ou export do Prime já pseudonimizado (importar:prime). O valor
 * `prime_anonimizado` ficou da 1ª versão: é pseudonimização (LGPD art. 13 §4), não anonimização.
 */
export const ORIGENS_DADO = ['sistema', 'simulado', 'prime_anonimizado'] as const;
/** Vínculo do veículo no Prime (`vloc_veiculo`); `INDISPONIVEL` vira null. */
export const VINCULOS_PRIME = ['proprio', 'locado', 'emprestado'] as const;
/** Produtos com preço na tabela da rede do Prime (precos_rede). */
export const PRODUTOS_POSTO = ['gasolina', 'etanol', 'diesel', 'diesel_s10'] as const;
/** De onde veio o preço do posto: RPA do Prime (ou seed) ou correção manual no Cadastro. */
export const ORIGENS_PRECO = ['rpa', 'manual'] as const;
/** Selo do posto no Cadastro (o condutor vê junto do posto recomendado). */
export const SELOS_POSTO = ['melhor_escolha', 'boa'] as const;
/** Motivo do bloqueio no Prime (`ParametroBloqueio`), classificado por classificarBloqueioPrime. */
export const BLOQUEIOS_PRIME = [
  'media_km',
  'venda_cancelada',
  'condutor_nao_autorizado',
  'combustivel_nao_autorizado',
  'capacidade_tanque',
  'outro',
] as const;
export const POSICOES_FOTO = [
  'frente',
  'traseira',
  'lateral_esquerda',
  'lateral_direita',
  'painel_hodometro',
  'pneus',
  'para_brisa',
] as const;

export const placaSchema = z
  .string()
  .transform(normalizarPlaca)
  .pipe(z.string().regex(PLACA_REGEX, 'Placa inválida'));

export const filialSchema = z.object({
  id,
  nome: z.string().min(1),
  cidade: z.string().min(1),
  uf: z.string().length(2),
});

/** Slug estável do departamento: minúsculas, dígitos e `_`, até 50 caracteres. */
export const departamentoCodigoSchema = z.string().regex(/^[a-z0-9_]{1,50}$/);

export const departamentoSchema = z.object({
  id,
  codigo: departamentoCodigoSchema,
  nome: z.string().min(1),
  ativo: z.boolean(),
});

export const condutorSchema = z.object({
  id,
  nome: z.string().min(1),
  /** Dado pessoal (LGPD): exibir com mascararCpf. Null = o Prime não tem o CPF. */
  cpf: z
    .string()
    .regex(/^\d{11}$/)
    .nullable(),
  /** Dado pessoal (LGPD): exibir com mascararCnh. */
  cnh: z.string().regex(/^\d{11}$/),
  /** Null = sem validade no cadastro (o Prime usa 01/01/2300 para "sem data"). */
  cnhValidade: z.coerce.date().nullable(),
  filialId: id,
  ativo: z.boolean(),
});

export const veiculoSchema = z.object({
  id,
  placa: placaSchema,
  marca: z.string().min(1),
  modelo: z.string().min(1),
  /** Ano do modelo; null = o Prime traz "INDISPONIVEL". */
  ano: z.number().int().min(1950).max(2100).nullable(),
  filialId: id,
  /** Null = sem departamento fixo (a planilha traz "LRV - SEM DEPARTAMENTO FIXO"). */
  departamentoId: id.nullable(),
  condutorId: id.nullable(),
  situacao: z.enum(VEICULO_SITUACOES),
  kmAtual: z.number().int().nonnegative(),
  /** Capacidade do tanque em litros (regra de bloqueio 2; editável pelo gestor). */
  capacidadeTanqueL: z.number().positive().nullable().optional(),
  combustivel: z.enum(COMBUSTIVEIS).nullable().optional(),
  /** Coletivo = sem condutor fixo (planilha: "SEM CONDUTOR FIXO" / "USO COLETIVO"). */
  uso: z.enum(VEICULO_USOS).optional(),
  tipo: z.enum(VEICULO_TIPOS).nullable().optional(),
});

/** Cartão de abastecimento no Prime: só o final do número sai do sistema. */
export const cartaoPrimeSchema = z.object({
  final: z.string().regex(/^\d{4}$/),
  status: z.enum(CARTAO_STATUS),
  motivo: z.string().nullable(),
});

export const contratoSchema = z.object({
  id,
  veiculoId: id,
  tipo: z.enum(CONTRATO_TIPOS),
  inicio: z.coerce.date(),
  fim: z.coerce.date().nullable(),
  valorMensal: z.number().nonnegative().nullable(),
  franquiaKmMensal: z.number().int().nonnegative().nullable(),
  /** Franquia de pneus prevista no contrato da locadora (F09). */
  franquiaPneus: z.number().int().nonnegative().nullable(),
});

export const fotoEvidenciaSchema = z.object({
  posicao: z.enum(POSICOES_FOTO),
  url: z.string().min(1),
  /** R5: hash SHA-256 (hex) do arquivo original. */
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  capturadaEm: dataHora,
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});

export const checklistSchema = z.object({
  id,
  veiculoId: id,
  condutorId: id,
  realizadoEm: dataHora,
  km: z.number().int().nonnegative(),
  itens: z.array(
    z.object({
      item: z.string().min(1),
      status: z.enum(['ok', 'nok']),
      observacao: z.string().optional(),
    }),
  ),
  fotos: z.array(fotoEvidenciaSchema),
  assinaturaUrl: z.string().nullable(),
});

export const chamadoSchema = z.object({
  id,
  veiculoId: id.nullable(),
  abertoPor: z.string().min(1),
  canal: z.enum(['whatsapp', 'formulario', 'web']),
  categoria: z.string().min(1),
  prioridade: z.enum(PRIORIDADES),
  status: z.enum(CHAMADO_STATUS),
  slaHoras: z.number().int().positive(),
  responsavel: z.string().nullable(),
  descricao: z.string().min(1),
  abertoEm: dataHora,
  /** C5: OS-AAAAMMDD-NNNN (dia de Cuiabá). */
  protocolo: z
    .string()
    .regex(/^OS-\d{8}-\d{4}$/)
    .optional(),
  categoriaId: id.nullable().optional(),
  prazoEm: dataHora.nullable().optional(),
  emTratamentoEm: dataHora.nullable().optional(),
});

export const manutencaoSchema = z.object({
  id,
  veiculoId: id,
  tipo: z.enum(MANUTENCAO_TIPOS),
  descricao: z.string().min(1),
  prestador: z.string().nullable(),
  custo: z.number().nonnegative(),
  km: z.number().int().nonnegative().nullable(),
  data: z.coerce.date(),
});

export const multaSchema = z.object({
  id,
  veiculoId: id,
  condutorId: id.nullable(),
  dataInfracao: dataHora,
  codigoInfracao: z.string().nullable(),
  descricao: z.string().min(1),
  valor: z.number().nonnegative(),
  prazoRecurso: z.coerce.date().nullable(),
  status: z.enum(MULTA_STATUS),
});

export const documentoSchema = z.object({
  id,
  veiculoId: id.nullable(),
  tipo: z.enum(DOCUMENTO_TIPOS),
  descricao: z.string().nullable(),
  vencimento: z.coerce.date().nullable(),
  url: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

/** Posto da rede credenciada do Prime. Empresa: CNPJ e endereço são públicos (não é LGPD). */
export const postoSchema = z.object({
  id,
  /** Só dígitos. */
  cnpj: z.string().regex(/^\d{14}$/),
  nome: z.string().min(1),
  razaoSocial: z.string().nullable(),
  endereco: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().length(2).nullable(),
  telefone: z.string().nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  horarioFuncionamento: z.string().nullable(),
});

/** Preço de um produto num posto, como o posto informou ao Prime em `atualizadoEm`. */
export const precoPostoSchema = z.object({
  postoId: id,
  produto: z.enum(PRODUTOS_POSTO),
  preco: z.number().positive(),
  atualizadoEm: dataHora,
});

export type ContratoTipo = (typeof CONTRATO_TIPOS)[number];
export type VeiculoSituacao = (typeof VEICULO_SITUACOES)[number];
export type DepartamentoCodigo = (typeof DEPARTAMENTOS)[number];
export type EmpresaCodigo = (typeof EMPRESAS)[number];
export type VeiculoUso = (typeof VEICULO_USOS)[number];
export type VeiculoTipo = (typeof VEICULO_TIPOS)[number];
export type OrcamentoCategoria = (typeof ORCAMENTO_CATEGORIAS)[number];
export type ChecklistPrazoSituacao = (typeof CHECKLIST_PRAZO_SITUACOES)[number];
export type ChecklistSemanaStatus = (typeof CHECKLIST_SEMANA_STATUS)[number];
export type Filial = z.infer<typeof filialSchema>;
export type Departamento = z.infer<typeof departamentoSchema>;
export type Condutor = z.infer<typeof condutorSchema>;
export type Veiculo = z.infer<typeof veiculoSchema>;
export type Contrato = z.infer<typeof contratoSchema>;
export type FotoEvidencia = z.infer<typeof fotoEvidenciaSchema>;
export type Checklist = z.infer<typeof checklistSchema>;
export type Chamado = z.infer<typeof chamadoSchema>;
export type EvidenciaTipo = (typeof EVIDENCIA_TIPOS)[number];
export type Manutencao = z.infer<typeof manutencaoSchema>;
export type Multa = z.infer<typeof multaSchema>;
export type Documento = z.infer<typeof documentoSchema>;
export type CartaoPrime = z.infer<typeof cartaoPrimeSchema>;
export type Papel = (typeof PAPEIS)[number];
export type Origem = (typeof ORIGENS)[number];
export type Combustivel = (typeof COMBUSTIVEIS)[number];
export type AtendimentoSituacao = (typeof ATENDIMENTO_SITUACOES)[number];
export type NivelCombustivel = (typeof NIVEIS_COMBUSTIVEL)[number];
export type RevisaoSituacao = (typeof REVISAO_SITUACOES)[number];
export type OrigemDado = (typeof ORIGENS_DADO)[number];
export type AbastecimentoStatus = (typeof ABASTECIMENTO_STATUS)[number];
export type VinculoPrime = (typeof VINCULOS_PRIME)[number];
export type ProdutoPosto = (typeof PRODUTOS_POSTO)[number];
export type OrigemPreco = (typeof ORIGENS_PRECO)[number];
export type SeloPosto = (typeof SELOS_POSTO)[number];
export type BloqueioPrime = (typeof BLOQUEIOS_PRIME)[number];
export type Posto = z.infer<typeof postoSchema>;
export type PrecoPosto = z.infer<typeof precoPostoSchema>;
