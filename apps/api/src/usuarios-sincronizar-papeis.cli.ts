// Corrige quem ficou com papeis_logto = [] (#126): relê os papéis no Logto pela Management
// API (M2M) e, com --aplicar, grava e audita `usuario.papeis_alterados`. Sem --aplicar, só lista.
//   pnpm --filter @frota/api usuarios:sincronizar-papeis [--aplicar]
//   na imagem da API: node dist/usuarios-sincronizar-papeis.cli.js [--aplicar]
// Roda fora do NestJS: monta as dependências à mão. Sai com 1 em erro ou se algum falhar.
import { createDb } from '@frota/db';
import { LogtoManagement } from './auth/logto-management';
import { UsuariosRepositorioDrizzle } from './auth/usuarios.repositorio';
import { UsuariosService } from './auth/usuarios.service';
import { carregarConfig } from './config/config';
import { AuditoriaService } from './core/auditoria.service';

const aplicar = process.argv.includes('--aplicar');
const config = carregarConfig();
const conexao = createDb(config.DATABASE_URL, { max: 2 });
const servico = new UsuariosService(
  new UsuariosRepositorioDrizzle(conexao.db),
  new LogtoManagement(config),
  new AuditoriaService(conexao.db),
);

try {
  const { itens } = await servico.corrigirPapeisVazios({ aplicar });
  for (const i of itens) {
    console.info(`${i.situacao.padEnd(18)} ${i.logtoId} ${i.nome ?? ''} [${i.papeis.join(', ')}]`);
  }
  const corrigir = itens.filter((i) => i.situacao === 'a_corrigir').length;
  console.info(
    `\n${itens.length} usuário(s) sem papéis` +
      (aplicar ? '.' : `; ${corrigir} a corrigir. Rode de novo com --aplicar para gravar.`),
  );
  if (itens.some((i) => i.situacao === 'falhou')) process.exitCode = 1;
} catch (erro) {
  console.error('sincronizar papéis falhou:', (erro as Error).message);
  process.exitCode = 1;
} finally {
  await conexao.sql.end({ timeout: 5 });
}
