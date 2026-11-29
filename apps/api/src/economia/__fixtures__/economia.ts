// Dublê do EconomiaRepositorio com dados sintéticos (postos e cidades inventados).
import type { GrupoAbastecimento, PrecoRede } from '@frota/domain';
import type { Escopo } from '../../auth/escopo';
import { EconomiaRepositorio, type RecorteEconomia } from '../economia.repositorio';

export const GRUPOS: GrupoAbastecimento[] = [
  {
    mes: '2031-04',
    empresa: 'Empresa Teste',
    cidade: 'Cidade Alfa',
    combustivel: 'gasolina',
    produtoPrime: 'GASOLINA COMUM',
    precoLitro: 6.5,
    litros: 100,
    valor: 650,
    quantidade: 2,
  },
  {
    mes: '2031-05',
    empresa: 'Empresa Teste',
    cidade: 'Cidade Sem Rede',
    combustivel: 'gasolina',
    produtoPrime: 'GASOLINA COMUM',
    precoLitro: 6.5,
    litros: 50,
    valor: 325,
    quantidade: 1,
  },
];

export const PRECOS: PrecoRede[] = [
  { cidade: 'Cidade Alfa', produto: 'gasolina', preco: 5.6, posto: 'Posto Teste B' },
  { cidade: 'Cidade Alfa', produto: 'gasolina', preco: 5.2, posto: 'Posto Teste A' },
];

export class EconomiaRepositorioFalso extends EconomiaRepositorio {
  chamadas: { recorte: RecorteEconomia; escopo: Escopo }[] = [];

  grupos(recorte: RecorteEconomia, escopo: Escopo) {
    this.chamadas.push({ recorte, escopo });
    return Promise.resolve(GRUPOS);
  }

  precosRede() {
    return Promise.resolve(PRECOS);
  }
}
