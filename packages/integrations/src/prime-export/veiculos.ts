// Cadastro de veículos do Prime (`json/veiculo.json`, aba "Veiculos" do .xlsx). Valida e
// normaliza cada linha (R7); quem grava é o CLI importar:prime, sempre depois de anonimizar.
import { COMBUSTIVEIS, PLACA_REGEX, VEICULO_TIPOS, VINCULOS_PRIME } from '@frota/domain';
import { z } from 'zod';
import {
  anoPrime,
  ativoPrime,
  cartaoFinalPrime,
  combustivelDoVeiculo,
  dataHoraPrime,
  digitosPrime,
  extrairLinhas,
  inteiroPrime,
  leitor,
  numeroPrime,
  resultadoVazio,
  textoPrime,
  tipoVeiculoPrime,
  vinculoPrime,
  placaPrime,
  type ResultadoPrime,
} from './normalizar';

const veiculoPrimeSchema = z.object({
  linha: z.number().int().nonnegative(),
  codigoPrime: z.number().int().nonnegative(),
  placa: z.string().regex(PLACA_REGEX),
  marca: z.string().min(1).nullable(),
  modelo: z.string().min(1).nullable(),
  ano: z.number().int().nullable(),
  tipo: z.enum(VEICULO_TIPOS).nullable(),
  tipoPrime: z.string().nullable(),
  combustivel: z.enum(COMBUSTIVEIS).nullable(),
  capacidadeTanqueL: z.number().positive().max(2000).nullable(),
  kmAtual: z.number().int().nonnegative().nullable(),
  chassi: z.string().min(1).nullable(),
  renavam: z
    .string()
    .regex(/^\d{9,11}$/)
    .nullable(),
  cartaoFinal: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
  prefixo: z.string().nullable(),
  vinculo: z.enum(VINCULOS_PRIME).nullable(),
  ativo: z.boolean(),
  saldoContratado: z.number().nonnegative().nullable(),
  saldoRestante: z.number().nullable(),
  unidade: z.string().nullable(),
  subunidade: z.string().nullable(),
  cadastradoEm: z.date().nullable(),
  dadosPrime: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
});
export type VeiculoPrime = z.output<typeof veiculoPrimeSchema>;

/** Campos de controle guardados crus em `veiculos.dados_prime` (nenhum é dado pessoal). */
export const CAMPOS_CONTROLE_VEICULO = [
  'cod_master_veiculo',
  'cod_unidade_veiculo',
  'cod_unidade2_veiculo',
  'cod_unidade_manutencao',
  'cod_modelo_veiculo',
  'tipocomb_veiculo',
  'controle_tipo_veiculo',
  'controle_intervalo_veiculo',
  'bloqueia_tanque_veiculo',
  'liberaVeiculo',
  'status_veiculo',
  'tipo_qtde_abastecimentos',
  'valor_veiculo',
  'cor_veiculo',
] as const;

/** Positivo ou null (o Prime usa 0 para "não informado" em tanque e saldo). */
const positivoOuNulo = (n: number | null | undefined) => (n && n > 0 ? n : null);

export function importarVeiculosPrime(json: unknown): ResultadoPrime<VeiculoPrime> {
  const r = resultadoVazio<VeiculoPrime>();
  const linhas = extrairLinhas(json, 'cod_veiculo');
  if (linhas === null) {
    r.erros.push({ linha: 0, mensagens: ['formato do arquivo de veículos não reconhecido'] });
    return r;
  }
  const codigos = new Map<number, number>();
  const placas = new Map<string, number>();

  for (const { linha, dados } of linhas) {
    r.totalLinhas++;
    const col = leitor(dados);
    const msgs: string[] = [];

    const codigo = inteiroPrime(col('cod_veiculo'));
    if (codigo === null || codigo === undefined || codigo < 0) msgs.push('cod_veiculo inválido');
    const placa = placaPrime(col('placa_veiculo'));
    if (!placa) msgs.push('placa_veiculo inválida');
    const km = inteiroPrime(col('km_veiculo'));
    if (km === undefined || (km !== null && km < 0)) msgs.push('km_veiculo inválido');
    const tanque = numeroPrime(col('cap_tanque_veiculo'));
    if (tanque === undefined) msgs.push('cap_tanque_veiculo inválido');

    const anoTexto = col('ano_veiculo');
    const ano = anoPrime(anoTexto);
    if (ano === undefined)
      r.avisos.push({ linha, mensagem: 'ano_veiculo ilegível: gravado sem ano' });

    const tipoTexto = textoPrime(col('tipo_veiculo'));
    const tipo = tipoVeiculoPrime(tipoTexto);
    if (tipo === undefined) {
      r.avisos.push({ linha, mensagem: 'tipo_veiculo desconhecido: gravado sem tipo' });
    }
    const combTexto = textoPrime(col('combustivel'));
    const combustivel = combustivelDoVeiculo(combTexto);
    if (combustivel === undefined) {
      r.avisos.push({ linha, mensagem: 'combustivel desconhecido: gravado sem combustível' });
    }
    const vincTexto = textoPrime(col('vloc_veiculo'));
    const vinculo = vinculoPrime(vincTexto);
    if (vinculo === undefined) {
      r.avisos.push({ linha, mensagem: 'vloc_veiculo desconhecido: gravado sem vínculo' });
    }

    const renavamDigitos = digitosPrime(col('renavam_veiculo'));
    const renavam = renavamDigitos && /^\d{9,11}$/.test(renavamDigitos) ? renavamDigitos : null;
    if (renavamDigitos && !renavam) {
      r.avisos.push({ linha, mensagem: 'renavam_veiculo com formato inválido: descartado' });
    }
    const chassiTexto = textoPrime(col('chassi_veiculo'));
    const chassi =
      chassiTexto && /^[A-Z0-9]{11,17}$/i.test(chassiTexto) ? chassiTexto.toUpperCase() : null;

    const dadosPrime: VeiculoPrime['dadosPrime'] = {};
    for (const campo of CAMPOS_CONTROLE_VEICULO) {
      const v = col(campo);
      dadosPrime[campo] = typeof v === 'number' || typeof v === 'boolean' ? v : textoPrime(v);
    }

    if (codigo !== null && codigo !== undefined && codigos.has(codigo)) {
      msgs.push(`cod_veiculo repetido (já na linha ${codigos.get(codigo)})`);
    }
    if (placa && placas.has(placa)) msgs.push(`placa repetida (já na linha ${placas.get(placa)})`);
    if (msgs.length > 0) {
      r.erros.push({ linha, mensagens: msgs });
      continue;
    }

    const candidato = {
      linha,
      codigoPrime: codigo,
      placa,
      marca: textoPrime(col('ma_veiculo')),
      modelo: textoPrime(col('mo_veiculo')),
      ano: ano ?? null,
      tipo: tipo ?? null,
      tipoPrime: tipoTexto,
      combustivel: combustivel ?? null,
      capacidadeTanqueL: positivoOuNulo(tanque),
      kmAtual: km ?? null,
      chassi,
      renavam,
      cartaoFinal: cartaoFinalPrime(col('nm_cartao_veiculo')),
      prefixo: textoPrime(col('prefixo_veiculo')),
      vinculo: vinculo ?? null,
      ativo: ativoPrime(col('status_veiculo')),
      saldoContratado: positivoOuNulo(numeroPrime(col('saldo_contratado_veiculo'))),
      saldoRestante: numeroPrime(col('saldo_restante_veiculo')) ?? null,
      unidade: textoPrime(col('unidade')),
      subunidade: textoPrime(col('subunidade')),
      cadastradoEm: dataHoraPrime(col('data_cadastro_veiculo')) ?? null,
      dadosPrime,
    };
    const ok = veiculoPrimeSchema.safeParse(candidato);
    if (!ok.success) {
      r.erros.push({
        linha,
        mensagens: ok.error.issues.map((i) => `${i.path.join('.')} inválido`),
      });
      continue;
    }
    codigos.set(ok.data.codigoPrime, linha);
    placas.set(ok.data.placa, linha);
    r.validos.push(ok.data);
  }
  return r;
}
