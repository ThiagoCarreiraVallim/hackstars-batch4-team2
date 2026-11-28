// Lembrete diário do checklist semanal: `pnpm lembretes:checklist`.
// O agendamento é externo (crontab ou EventBridge), uma vez por dia. Sai com 1 em erro.
import { PrismaClient } from '@prisma/client';
import { AgenteClient } from './lib/agente.client';
import { loadConfig } from './lib/config';
import { AuditoriaRepository } from './repositories/auditoria.repository';
import { ChecklistPendenteRepository } from './repositories/checklist-pendente.repository';
import { LembreteChecklistService } from './services/lembrete-checklist.service';

const config = loadConfig();
const prisma = new PrismaClient();
const service = new LembreteChecklistService(
  new ChecklistPendenteRepository(),
  new AgenteClient(config.agente),
  new AuditoriaRepository(prisma),
);

try {
  const r = await service.executar();
  console.log(
    `lembretes do checklist · semana ${r.semanaInicio}: ${r.pendentes} pendentes, ` +
      `${r.aceitos} aceitos, ${r.ignorados} ignorados`,
  );
} catch (erro) {
  console.error('lembretes do checklist falharam:', (erro as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
