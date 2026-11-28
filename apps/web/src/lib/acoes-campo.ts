'use server';

// Server Actions do /campo (condutor). A permissão é checada aqui, no servidor.
import { can } from '@frota/auth';
import { abrirChamadoCampo } from './dados';
import type { EstadoForm } from './estado-form';
import { obterSessao } from './sessao';

/** Metadados de um arquivo do FormData (o mock não guarda o conteúdo). */
function metadados(valor: FormDataEntryValue | null): { tipo: string; bytes: number } | null {
  if (!valor || typeof valor === 'string' || valor.size === 0) return null;
  return { tipo: valor.type, bytes: valor.size };
}

const texto = (form: FormData, campo: string) => {
  const v = form.get(campo);
  return typeof v === 'string' ? v : undefined;
};

export async function acaoAbrirChamado(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!can(sessao, 'chamados:criar'))
    return { ok: false, mensagem: 'Seu perfil não pode abrir chamados.' };
  const r = await abrirChamadoCampo(
    {
      placa: texto(form, 'placa') ?? '',
      categoria: texto(form, 'categoria'),
      descricao: texto(form, 'descricao'),
      gps: texto(form, 'gps'),
      latitude: texto(form, 'latitude'),
      longitude: texto(form, 'longitude'),
      precisao: texto(form, 'precisao'),
      foto: metadados(form.get('foto')),
      audio: metadados(form.get('audio')),
    },
    sessao!.nome,
  );
  if (!r.ok) return { ok: false, mensagem: 'Confira o que faltou.', erros: r.erros };
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/chamados');
  const { redirect } = await import('next/navigation');
  return redirect(`/campo/chamado?aberto=${r.chamado.numero}`);
}
