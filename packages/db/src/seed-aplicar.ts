// Grava o seed simulado num banco já migrado. Idempotente: IDs determinísticos + ON CONFLICT
// (rodar de novo só atualiza as colunas novas e registra mais um `seed.executado` no audit_log).
// Usado por `pnpm db:seed` (seed.cli.ts) e pela migração do deploy (migrar.ts).
import { sql as sqlTag } from 'drizzle-orm';
import type { Db } from './client';
import {
  abastecimentos,
  auditLog,
  chamados,
  checklistBlocos,
  checklistFotosExigidas,
  checklistItens,
  checklistModelos,
  checklists,
  condutores,
  contratos,
  departamentos,
  empresas,
  filiais,
  multas,
  orcamentos,
  postos,
  precosPostos,
  regrasAbastecimento,
  revisoesProgramadas,
  subunidades,
  tanquesModelo,
  telefonesPessoa,
  veiculos,
} from './schema';
import { SEMENTE_PADRAO, gerarSeed } from './seed';
import { aplicarPerguntasChecklist } from './seed-checklist-perguntas';
import { aplicarSeedChecklistSemanal } from './seed-checklist-semanal';
import { aplicarSeedCotas } from './seed-cotas';
import { aplicarSeedEmprestimos } from './seed-emprestimos';
import { aplicarSeedEscopo } from './seed-escopo';
import { aplicarSeedVeiculosFicha } from './seed-veiculos-ficha';
import { aplicarSeedMetas } from './seed-metas';

const excluded = (coluna: string) => sqlTag.raw(`excluded."${coluna}"`);

/** Insere os dados simulados e devolve um resumo para o log. */
export async function aplicarSeedSimulado(db: Db): Promise<string> {
  const dados = gerarSeed();
  await db.transaction(async (tx) => {
    await tx.insert(empresas).values(dados.empresas).onConflictDoNothing();
    await tx
      .insert(filiais)
      .values(dados.filiais)
      .onConflictDoUpdate({
        target: filiais.id,
        set: {
          empresaId: excluded('empresa_id'),
          unidadePrime: excluded('unidade_prime'),
          origemDado: excluded('origem_dado'),
        },
      });
    await tx.insert(departamentos).values(dados.departamentos).onConflictDoNothing();
    await tx
      .insert(subunidades)
      .values(dados.subunidades)
      .onConflictDoUpdate({ target: subunidades.id, set: { origemDado: excluded('origem_dado') } });
    // condutores e veículos de seeds antigos ganham as colunas novas (telefone, cartão...)
    await tx
      .insert(condutores)
      .values(dados.condutores)
      .onConflictDoUpdate({
        target: condutores.id,
        set: {
          telefone: excluded('telefone'),
          papel: excluded('papel'),
          codigoPrime: excluded('codigo_prime'),
          empresaId: excluded('empresa_id'),
          cargo: excluded('cargo'),
          cnhCategoria: excluded('cnh_categoria'),
          origemDado: excluded('origem_dado'),
        },
      });
    // o trigger da migração 0003 já cria o principal a partir de condutores.telefone;
    // aqui entram os extras (e o principal de bancos sem o trigger)
    await tx.insert(telefonesPessoa).values(dados.telefonesPessoa).onConflictDoNothing();
    await tx.insert(tanquesModelo).values(dados.tanquesModelo).onConflictDoNothing();
    await tx
      .insert(veiculos)
      .values(dados.veiculos)
      .onConflictDoUpdate({
        target: veiculos.id,
        set: {
          combustivel: excluded('combustivel'),
          capacidadeTanqueL: excluded('capacidade_tanque_l'),
          cartaoFinal: excluded('cartao_final'),
          cartaoStatus: excluded('cartao_status'),
          cartaoMotivo: excluded('cartao_motivo'),
          empresaId: excluded('empresa_id'),
          uso: excluded('uso'),
          tipo: excluded('tipo'),
          codigoPrime: excluded('codigo_prime'),
          centroCustoId: excluded('centro_custo_id'),
          vinculoPrime: excluded('vinculo_prime'),
          tipoPrime: excluded('tipo_prime'),
          prefixo: excluded('prefixo'),
          saldoContratado: excluded('saldo_contratado'),
          saldoRestante: excluded('saldo_restante'),
          primeAtualizadoEm: excluded('prime_atualizado_em'),
          origemDado: excluded('origem_dado'),
        },
      });
    await tx.insert(contratos).values(dados.contratos).onConflictDoNothing();
    await tx.insert(regrasAbastecimento).values(dados.regrasAbastecimento).onConflictDoNothing();
    await tx.insert(checklistModelos).values(dados.checklistModelos).onConflictDoNothing();
    await tx.insert(checklistBlocos).values(dados.checklistBlocos).onConflictDoNothing();
    await tx.insert(checklistItens).values(dados.checklistItens).onConflictDoNothing();
    await tx
      .insert(checklistFotosExigidas)
      .values(dados.checklistFotosExigidas)
      .onConflictDoNothing();
    await aplicarPerguntasChecklist(tx);
    await tx.insert(checklists).values(dados.checklists).onConflictDoNothing();
    await tx.insert(postos).values(dados.postos).onConflictDoNothing();
    await tx.insert(precosPostos).values(dados.precosPostos).onConflictDoNothing();
    await tx
      .insert(abastecimentos)
      .values(dados.abastecimentos)
      .onConflictDoUpdate({
        target: abastecimentos.id,
        set: {
          postoId: excluded('posto_id'),
          precoLitro: excluded('preco_litro'),
          kmAnterior: excluded('km_anterior'),
          produtoPrime: excluded('produto_prime'),
          tipoVendaPrime: excluded('tipo_venda_prime'),
          emissaoCo2Kg: excluded('emissao_co2_kg'),
          origemDado: excluded('origem_dado'),
        },
      });
    await tx.insert(chamados).values(dados.chamados).onConflictDoNothing();
    await tx.insert(multas).values(dados.multas).onConflictDoNothing();
    await tx.insert(revisoesProgramadas).values(dados.revisoesProgramadas).onConflictDoNothing();
    await tx.insert(orcamentos).values(dados.orcamentos).onConflictDoNothing();
    await aplicarSeedChecklistSemanal(tx, dados);
    await aplicarSeedCotas(tx);
    await aplicarSeedEscopo(tx);
    await aplicarSeedVeiculosFicha(tx);
    await aplicarSeedMetas(tx);
    await aplicarSeedEmprestimos(tx, dados);
    await tx.insert(auditLog).values({
      atorId: 'seed',
      acao: 'seed.executado',
      entidade: 'sistema',
      origem: 'seed',
      dados: {
        simulado: true,
        semente: SEMENTE_PADRAO,
        filiais: dados.filiais.length,
        veiculos: dados.veiculos.length,
        condutores: dados.condutores.length,
      },
    });
  });
  return (
    `Seed simulado OK: ${dados.filiais.length} filiais, ${dados.veiculos.length} veículos, ` +
    `${dados.condutores.length} pessoas, ${dados.contratos.length} contratos, ` +
    `${dados.abastecimentos.length} abastecimentos, modelo de checklist C1.`
  );
}
