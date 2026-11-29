// Tick dos resumos agendados por WhatsApp (#104): `pnpm resumos:tick`. Agendamento externo a
// cada minuto (crontab ou EventBridge), quando o tick dentro da API está desligado
// (RESUMOS_TICK_INTERVALO_S=0). Roda fora do NestJS: monta as dependências à mão. Sai com 1 em erro.
import { createDb } from '@frota/db';
import { AgenteAssinaturasRepositorioDrizzle } from './agente-assinaturas/agente-assinaturas.repositorio';
import {
  ResumosAgendadosService,
  criarAgenteResumos,
  opcoesResumos,
} from './agente-assinaturas/resumos-agendados.service';
import { carregarConfig } from './config/config';
import { AuditoriaService } from './core/auditoria.service';

const config = carregarConfig();
const conexao = createDb(config.DATABASE_URL, { max: 2 });
const servico = new ResumosAgendadosService(
  new AgenteAssinaturasRepositorioDrizzle(conexao.db),
  new AuditoriaService(conexao.db),
  criarAgenteResumos(config),
  opcoesResumos(config),
);

try {
  const r = await servico.tick();
  console.info(
    r
      ? `resumos agendados: ${r.enviados} enviados ao agente, ${r.falhas} para tentar de novo`
      : 'resumos agendados: agente não configurado; nada feito',
  );
} catch (erro) {
  console.error('tick dos resumos falhou:', (erro as Error).message);
  process.exitCode = 1;
} finally {
  await conexao.sql.end({ timeout: 5 });
}
