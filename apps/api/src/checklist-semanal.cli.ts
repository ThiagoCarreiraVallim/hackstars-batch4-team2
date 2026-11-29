// Tick do checklist semanal (F04/C2): `pnpm checklists:tick` (e o alias `pnpm lembretes:checklist`).
// Agendamento externo a cada minuto (crontab ou EventBridge). Aprova automaticamente quem
// esperou 10 min, bloqueia o cartão na sexta 17h sem entrega, libera quem ficou em dia e manda o
// lembrete com menos de 24 h. Advisory lock: uma segunda execução simultânea sai sem fazer nada.
// Roda fora do NestJS (sem servidor HTTP): monta as dependências à mão. Sai com 1 em erro.
import { createDb } from '@frota/db';
import { ChecklistsRepositorioDrizzle } from './checklists/checklists.repositorio';
import { criarPrime } from './checklists/prime';
import { ChecklistSemanalRepositorioDrizzle } from './checklists/semanal/checklist-semanal.repositorio';
import {
  ChecklistSemanalService,
  criarAgente,
  opcoesSemanal,
} from './checklists/semanal/checklist-semanal.service';
import { criarEscopo } from './checklists/semanal/escopo';
import { carregarConfig } from './config/config';
import { AuditoriaService } from './core/auditoria.service';

const config = carregarConfig();
// 1 conexão fica reservada para a trava (pg_advisory_lock é por sessão)
const conexao = createDb(config.DATABASE_URL, { max: 3 });
const servico = new ChecklistSemanalService(
  new ChecklistSemanalRepositorioDrizzle(conexao),
  new ChecklistsRepositorioDrizzle(conexao.db),
  new AuditoriaService(conexao.db),
  criarPrime(config),
  criarAgente(config),
  opcoesSemanal(config),
  criarEscopo(conexao.db),
);

try {
  const r = await servico.tick();
  console.info(
    r
      ? `checklist semanal: ${r.aprovados} aprovados, ${r.bloqueados} bloqueados, ` +
          `${r.liberados} liberados, ${r.lembretes} lembretes, ${r.falhas} falhas no Prime`
      : 'checklist semanal: outro tick em andamento; nada feito',
  );
} catch (erro) {
  console.error('tick do checklist semanal falhou:', (erro as Error).message);
  process.exitCode = 1;
} finally {
  await conexao.sql.end({ timeout: 5 });
}
