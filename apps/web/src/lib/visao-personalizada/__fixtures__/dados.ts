// Dados prontos para os testes: a fixture sintética da C3 passada pelo mesmo caminho da tela.
import { bloqueiosSchema, gastosSchema } from '../../indicadores/api';
import {
  agruparDaConfig,
  configPadrao,
  dimensoesDoIndicador,
  normalizarConfig,
  type ConfigVisao,
  type DimensaoVisao,
} from '../config';
import { consultaDaConfig, paraDados } from '../fonte';
import type { DadosVisao, Registro } from '../pivo';
import { respostaBloqueiosFixture, respostaGastosFixture } from './indicadores-c3';

export const AGORA = new Date('2026-03-15T12:00:00Z');

export function configTeste(mudancas: Partial<ConfigVisao> = {}): ConfigVisao {
  return normalizarConfig({ ...configPadrao(AGORA), ...mudancas });
}

/** Dados da fixture para a configuração (agrupados por todas as dimensões, se `tudo`). */
export function dadosTeste(config: ConfigVisao, tudo = false): DadosVisao {
  const agrupar: DimensaoVisao[] = tudo
    ? [...dimensoesDoIndicador(config.indicador)]
    : agruparDaConfig(config);
  const consulta = consultaDaConfig(config);
  const q = { ...config.periodo, ...consulta };
  const resposta =
    config.indicador === 'bloqueios'
      ? bloqueiosSchema.parse(respostaBloqueiosFixture(q, agrupar))
      : gastosSchema.parse(respostaGastosFixture(q, agrupar));
  return paraDados(config, agrupar, consulta, resposta, true);
}

/** Dados à mão (poucas linhas) para conferir conta por conta. */
export function dadosManuais(
  registros: (Partial<Record<DimensaoVisao, string>> & { v: number })[],
  rotulos: DadosVisao['rotulos'] = {},
): DadosVisao {
  const lista: Registro[] = registros.map(({ v, ...d }) => ({
    d,
    valor: v,
    litros: v / 10,
    quantidade: v,
  }));
  return {
    fonte: 'gastos',
    periodo: { de: '2025-01', ate: '2025-12' },
    agrupar: [
      'mes',
      'empresa',
      'cidade',
      'filial',
      'departamento',
      'categoria',
      'combustivel',
      'frota',
    ],
    consulta: {},
    registros: lista,
    rotulos,
    origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' },
    fixture: false,
  };
}
