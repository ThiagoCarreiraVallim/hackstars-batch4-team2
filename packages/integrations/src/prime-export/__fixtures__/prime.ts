// Linhas SINTÉTICAS no layout do export do Prime (mesmas colunas e formatos do perfil dos
// dados reais, nenhum valor real): nomes, CPFs, placas, CNPJs e unidades são inventados.
import { completarCnpj, completarCpf } from '@frota/domain';

export const CPF_TESTE = completarCpf('100200300');
export const CPF_TESTE_2 = completarCpf('400500600');
export const CNPJ_POSTO = completarCnpj('990001110001');
export const CNPJ_POSTO_2 = completarCnpj('990002220001');

export function cpfFormatado(cpf: string) {
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}
export function cnpjFormatado(c: string) {
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}

export function veiculoBruto(mais: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    cod_veiculo: 11,
    cod_master_veiculo: 0,
    mo_veiculo: 'STRADA',
    ma_veiculo: 'FIAT',
    placa_veiculo: 'TST-1234',
    cod_unidade_veiculo: 4,
    prefixo_veiculo: null,
    vloc_veiculo: 'PROPRIO',
    tipocomb_veiculo: 2,
    controle_tipo_veiculo: 1,
    saldo_restante_veiculo: 40.14,
    saldo_contratado_veiculo: 185.0,
    km_veiculo: 45210,
    cap_tanque_veiculo: 55,
    nm_cartao_veiculo: '6000111122223333',
    chassi_veiculo: '9BDZZZ11ZZZ000001',
    status_veiculo: 1,
    ano_veiculo: '2021/2022',
    cor_veiculo: 'BRANCO',
    tipo_veiculo: 'UTILITÁRIO',
    controle_intervalo_veiculo: 120,
    bloqueia_tanque_veiculo: 1,
    ipva_veiculo: '01/01/2300 00:00:00',
    cod_unidade2_veiculo: 2,
    nm_cartao_auxiliar_veiculo: '6000999988887777',
    cod_unidade_manutencao: 2,
    liberaVeiculo: 1,
    cod_modelo_veiculo: 7,
    valor_veiculo: 0.0,
    renavam_veiculo: '00123456789',
    data_cadastro_veiculo: '15/03/2024 10:20:30',
    id_status: 1,
    unidade: 'FIL01',
    subunidade: 'FIL01 - SERVICOS',
    combustivel: 'FLEX',
    nome_cidade: null,
    ...mais,
  };
}

export function condutorBruto(mais: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    reg_condutor: 501,
    nm_condutor: 'FULANO DE TESTE SILVA',
    cnh_condutor: '123456',
    und_condutor: 4,
    val_condutor: '10/06/2030 00:00:00',
    status_condutor: 1,
    local_insercao_condutor: 'SISTEMA',
    und2_condutor: 9,
    obs_condutor: null,
    tel_condutor: '(66) 9 9000-0001',
    dt_cadastro_condutor: '02/01/2024 08:00:00',
    tipo_condutor: 1,
    cargo: 'MECANICO ',
    controle_intervalo_abastecimento: 120,
    tp_restricao: 0,
    cpf_condutor: cpfFormatado(CPF_TESTE),
    id_status: 1,
    rg_condutor: '1234567',
    Sexo: null,
    cat_condutor: 'ab',
    dtnasc_condutor: '1990-05-17T00:00:00',
    dt_emissao_cnh: '2015-02-03T00:00:00',
    email_condutor: 'Fulano.Teste@exemplo.com.br',
    nm_unidade: 'FIL01',
    nm_subunidade: 'FIL01 - COMERCIAL',
    matricula_condutor: null,
    ...mais,
  };
}

export function abastecimentoBruto(mais: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    posto: 'AUTO POSTO TESTE',
    posto_razao: 'POSTO TESTE COMBUSTIVEIS LTDA',
    endereco: ' AV DAS FLORES 100',
    estado: 'MT',
    cod_cliente: null,
    cod_terminal: '9000000001',
    latitude: '-11.8600001',
    longitude: '-55.5000001',
    CNPJ: cnpjFormatado(CNPJ_POSTO),
    Cidade: 'CIDADE TESTE',
    Bairro: 'CENTRO',
    data: '05/02/2025',
    hora: '07:45:10',
    kmAtual: '45210',
    kmAnterior: '44800',
    data_atualizacao_km: null,
    combustivel: 'DIESEL S10',
    valor: '312,45',
    numeroCartao: '6000111122223333',
    valorLitro: '6,29000000000001',
    quantidadeLitros: '49,674',
    tipo_servico: '1',
    codAbastecimento: '70001',
    status: 'OK',
    ParametroBloqueio: null,
    UltimaObservacaoAbastecimento: ' - ',
    TipoVenda: 'TEF',
    placa: 'TST-1234',
    prefixo: null,
    modelo: 'STRADA',
    baseVeiculo: null,
    centroDeCustoVeiculo: 'FIL01 - SERVICOS',
    marca: 'FIAT',
    renavam: '00123456789',
    ano_veiculo: '2021/2022',
    capacidade_tanque: 55,
    nome_cidade: 'CIDADE TESTE',
    motorizacao: null,
    cor: 'BRANCO',
    chassi: '9BDZZZ11ZZZ000001',
    KmHoraPorLitro: '8,25',
    KmHoraRodado: '410',
    TipoFrota: 'LEVE',
    EmissaoCO2: 131.4,
    condutor: 'FULANO DE TESTE SILVA',
    registroCondutor: '501',
    cnhcondutor: '00000123456',
    cpfcondutor: cpfFormatado(CPF_TESTE),
    centroDeCustoCondutor: 'FIL01 - COMERCIAL',
    matricula_condutor: null,
    nomeServico: 'DIESEL S10',
    ...mais,
  };
}

/** Relatório no formato que o RPA grava. */
export function relatorio(linhas: unknown[], relatorioNome = 'abastecimentos') {
  return {
    cliente: '9001',
    relatorio: relatorioNome,
    data: '28/11/2026',
    url: 'https://exemplo.invalid/relatorio',
    tabelas: [{ id: '', linhas }],
  };
}

export const CABECALHO_PRECOS = [
  'POSTO',
  'CNPJ',
  'STATUS',
  'ENDEREÇO',
  'CIDADE',
  'TELEFONE',
  'GASOLINA',
  'GASOLINA ANP',
  'ALCOOL',
  'ALCOOL ANP',
  'DIESEL',
  'DIESEL ANP',
  'DIESEL S10',
  'DIESEL S10 ANP',
  'HORARIO DE FUNCIONAMENTO',
  'DATA ATUALIZAÇÃO POSTO',
  'DATA ATUALIZAÇÃO ANP',
  'LAVAGEM SIMPLES',
  'LAVAGEM COMPLETA',
];

export function linhaPreco(mais: Partial<Record<string, string>> = {}): string[] {
  const base: Record<string, string> = {
    POSTO: 'AUTO POSTO TESTE',
    CNPJ: cnpjFormatado(CNPJ_POSTO),
    STATUS: 'ATIVO',
    ENDEREÇO: 'Av das Flores 100',
    CIDADE: 'CIDADE TESTE',
    TELEFONE: '(66) 3500-0000',
    GASOLINA: '6,390',
    'GASOLINA ANP': '0,000',
    ALCOOL: '4,590',
    'ALCOOL ANP': '0,000',
    DIESEL: '0,000',
    'DIESEL ANP': '0,000',
    'DIESEL S10': '6,190',
    'DIESEL S10 ANP': '0,000',
    'HORARIO DE FUNCIONAMENTO': '24 horas',
    'DATA ATUALIZAÇÃO POSTO': '27/11/2026 16:40:00',
    'DATA ATUALIZAÇÃO ANP': '--',
    'LAVAGEM SIMPLES': '0,000',
    'LAVAGEM COMPLETA': '3000,000',
    ...mais,
  };
  return CABECALHO_PRECOS.map((c) => base[c]!);
}
