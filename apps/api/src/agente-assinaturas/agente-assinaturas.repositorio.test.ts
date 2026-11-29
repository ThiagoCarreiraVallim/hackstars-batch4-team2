// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { agenteAssinaturas, usuarios } from '@frota/db';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { AgenteAssinaturasRepositorioDrizzle } from './agente-assinaturas.repositorio';

describeComBanco('AgenteAssinaturasRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new AgenteAssinaturasRepositorioDrizzle(conexao.db);
  const criados: string[] = [];
  afterAll(async () => {
    if (criados.length) await conexao.db.delete(usuarios).where(inArray(usuarios.id, criados));
    await conexao.sql.end();
  });

  async function usuario(dados: Partial<typeof usuarios.$inferInsert> = {}) {
    const [u] = await conexao.db
      .insert(usuarios)
      .values({
        logtoId: `teste-${sufixo()}`,
        telefone: `55659${String(Date.now()).slice(-8)}`,
        papeisLogto: ['gestor_filial'],
        agenteConsentimentoEm: new Date('2026-11-01T12:00:00Z'),
        ...dados,
      })
      .returning();
    criados.push(u!.id);
    return u!;
  }

  it('upsert por pessoa e tipo; contato; reserva idempotente e desfazer', async () => {
    const u = await usuario();
    expect(await repo.contato(u.id)).toEqual({ telefone: true, consentimento: true });
    await repo.salvar(u.id, [{ tipo: 'semanal_filial', ativo: true, horario: '08:00', dia: 1 }]);
    await repo.salvar(u.id, [
      { tipo: 'semanal_filial', ativo: true, horario: '09:30', dia: 5 },
      { tipo: 'diario_bloqueios', ativo: false, horario: '07:00', dia: null },
    ]);
    const linhas = await repo.doUsuario(u.id);
    expect(linhas.map((l) => [l.tipo, l.ativo, l.horario, l.dia])).toEqual([
      ['semanal_filial', true, '09:30', 5],
      ['diario_bloqueios', false, '07:00', null],
    ]);

    const envio = (await repo.paraEnvio()).filter((l) => l.usuarioId === u.id);
    expect(envio).toEqual([
      expect.objectContaining({
        tipo: 'semanal_filial',
        telefone: u.telefone,
        papeis: ['gestor_filial'],
      }),
    ]);

    const id = linhas[0]!.id;
    const agendado = new Date('2026-11-27T13:30:00Z');
    const agora = new Date('2026-11-27T13:30:20Z');
    expect(await repo.reservarEnvio(id, agendado, agora)).toBe(true);
    expect(await repo.reservarEnvio(id, agendado, new Date('2026-11-27T13:31:20Z'))).toBe(false);
    await repo.desfazerEnvio(id, agora, null);
    expect((await repo.doUsuario(u.id))[0]!.ultimoEnvioEm).toBeNull();
    expect(await repo.reservarEnvio(id, agendado, agora)).toBe(true);
    // desfazer de outra reserva não mexe na atual
    await repo.desfazerEnvio(id, new Date('2026-01-01T00:00:00Z'), null);
    expect((await repo.doUsuario(u.id))[0]!.ultimoEnvioEm).toEqual(agora);
    // desligada não reserva
    expect(await repo.reservarEnvio(linhas[1]!.id, agendado, agora)).toBe(false);
  });

  it('para envio só com consentimento, telefone e usuário ativo; contato do inativo = null', async () => {
    const sem = await usuario({ agenteConsentimentoEm: null });
    const semTelefone = await usuario({ telefone: null });
    const inativo = await usuario({ ativo: false });
    for (const u of [sem, semTelefone, inativo]) {
      await repo.salvar(u.id, [
        { tipo: 'diario_bloqueios', ativo: true, horario: '07:00', dia: null },
      ]);
    }
    const ids = new Set((await repo.paraEnvio()).map((l) => l.usuarioId));
    expect([sem, semTelefone, inativo].some((u) => ids.has(u.id))).toBe(false);
    expect(await repo.contato(semTelefone.id)).toEqual({ telefone: false, consentimento: true });
    expect(await repo.contato(inativo.id)).toBeNull();
  });

  it('checks do banco: horário e dia por tipo; usuário apagado leva as assinaturas', async () => {
    const u = await usuario();
    await expect(
      repo.salvar(u.id, [{ tipo: 'mensal_diretoria', ativo: true, horario: '08:00', dia: 31 }]),
    ).rejects.toThrow();
    await expect(
      repo.salvar(u.id, [{ tipo: 'diario_bloqueios', ativo: true, horario: '7:00', dia: null }]),
    ).rejects.toThrow();
    await repo.salvar(u.id, [{ tipo: 'mensal_diretoria', ativo: true, horario: '08:00', dia: 28 }]);
    await conexao.db.delete(usuarios).where(eq(usuarios.id, u.id));
    expect(
      await conexao.db
        .select()
        .from(agenteAssinaturas)
        .where(eq(agenteAssinaturas.usuarioId, u.id)),
    ).toEqual([]);
  });
});
