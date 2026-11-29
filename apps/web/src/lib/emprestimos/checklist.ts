// Rascunho do checklist de saída/devolução do empréstimo no celular (o viewLck do protótipo):
// validação antes do envio (mesmas mensagens da API) e o multipart para o Route Handler.
import { validarChecklistEmprestimo, type NivelCombustivel } from '@frota/domain';
import type { FotoCapturada, SimNao } from '../campo/checklist/rascunho';
import type { Tarefa } from './api';

export interface RascunhoEmprestimo {
  km: string;
  nivel: NivelCombustivel | null;
  respostas: Record<string, SimNao>;
  observacoes: string;
  fotos: Record<string, FotoCapturada>;
}

export const rascunhoVazio = (): RascunhoEmprestimo => ({
  km: '',
  nivel: null,
  respostas: {},
  observacoes: '',
  fotos: {},
});

const km = (valor: string) => {
  const t = valor.replace(/\D/g, '');
  return t ? Number(t) : null;
};

export function errosDoChecklist(t: Tarefa, r: RascunhoEmprestimo): string[] {
  return validarChecklistEmprestimo({
    fotosExigidas: t.fotosExigidas,
    fotosEnviadas: Object.keys(r.fotos),
    km: km(r.km),
    kmMinimo: t.kmMinimo,
    nivelCombustivel: r.nivel,
    // a resposta de problema não muda o "respondeu ou não"
    perguntas: t.perguntas.map((p) => ({ ...p, problemaQuando: 'sim' as const })),
    respostas: Object.entries(r.respostas).map(([item, valor]) => ({ item, valor })),
  });
}

/** Campo `dados` (JSON) + um arquivo `foto` por posição, na mesma ordem. */
export function formDoChecklist(t: Tarefa, r: RascunhoEmprestimo): FormData {
  const fotos = Object.values(r.fotos);
  const form = new FormData();
  form.set(
    'dados',
    JSON.stringify({
      etapa: t.etapa,
      km: km(r.km),
      nivel_combustivel: r.nivel,
      respostas: Object.entries(r.respostas).map(([item, valor]) => ({ item, valor })),
      observacoes: r.observacoes.trim() || null,
      fotos: fotos.map((f) => ({
        posicao: f.posicao,
        sha256: f.sha256,
        mimetype: f.mimetype,
        capturada_em: f.capturadaEm,
        latitude: f.latitude,
        longitude: f.longitude,
      })),
    }),
  );
  for (const f of fotos) form.append('foto', f.blob, `${f.posicao}.jpg`);
  return form;
}

export const rotuloEtapa = (etapa: Tarefa['etapa']) => (etapa === 'saida' ? 'saída' : 'devolução');

/** "O Comercial está emprestando este veículo ao Serviços. Responsável: Marta." */
export function textoTarefa(t: Tarefa): string {
  const base =
    t.etapa === 'saida'
      ? `O ${t.departamentoOrigem} está emprestando este veículo ao ${t.departamentoDestino}.`
      : `O ${t.departamentoDestino} está devolvendo este veículo ao ${t.departamentoOrigem}.`;
  return t.responsavel ? `${base} Responsável: ${t.responsavel.split(/\s+/)[0]}.` : base;
}
