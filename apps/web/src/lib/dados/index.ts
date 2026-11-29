// Camada de dados das telas. HOJE: mock (fixtures em ./__fixtures__, validadas com os schemas
// zod de @frota/domain, todas marcadas como simuladas). AMANHÃ: quando o backend existir
// (ADR 0002), troque o corpo de cada função por uma chamada à API (validando a resposta com
// o mesmo schema zod) e mantenha as assinaturas: as telas não mudam.
export * from './chamados-campo';
export * from './configuracoes';
export * from './financeiro';
export * from './importacoes';
export * from './nota-frota';
export * from './operacao';
export * from './ordens-servico';
export * from './painel';
export * from './painel-visoes';
export * from './pessoas';
export * from './prime';
export * from './relatorios';
export * from './veiculos';
