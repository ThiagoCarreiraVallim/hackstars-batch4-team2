// Lembrete diário do checklist semanal: `pnpm lembretes:checklist`.
// O agendamento é externo (crontab ou EventBridge), uma vez por dia. Sai com 1 em erro.
// Roda fora do NestJS (sem servidor HTTP): monta as dependências à mão.
import { createDb } from '@frota/db';
import { carregarConfig } from './config/config';
import { AuditoriaService } from './core/auditoria.service';
import { AgenteClient } from './lib/agente.client';
import { ChecklistPendenteRepository } from './repositories/checklist-pendente.repository';
import { LembreteChecklistService } from './services/lembrete-checklist.service';

const config = carregarConfig();
const { db, sql } = createDb(config.DATABASE_URL, { max: 1 });
const service = new LembreteChecklistService(
  new ChecklistPendenteRepository(),
  new AgenteClient({ url: config.AGENTE_URL, lembreteToken: config.AGENTE_LEMBRETE_TOKEN }),
  new AuditoriaService(db),
);

try {
  const r = await service.executar();
  console.info(
    `lembretes do checklist · semana ${r.semanaInicio}: ${r.pendentes} pendentes, ` +
      `${r.aceitos} aceitos, ${r.ignorados} ignorados`,
  );
} catch (erro) {
  console.error('lembretes do checklist falharam:', (erro as Error).message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
