// Fluxo do checklist do /campo (M2) por URL: ?passo=1..5&estado=captura|tremida|boa&marcadas=n
// Sem JS no cliente: cada botão é um link para o próximo estado. A câmera é simulada na demo.
import { PASSOS_FOTO } from './dados/operacao';

export type EstadoFoto = 'captura' | 'tremida' | 'boa';

export interface PassoChecklist {
  passo: number;
  total: number;
  estado: EstadoFoto;
  marcadas: number;
  refeitas: number;
}

const num = (v: string | undefined, padrao: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : padrao;
};

/** Lê a URL. Padrão do artboard: abre na foto 1 "tremida". */
export function lerPasso(q: Record<string, string | undefined>): PassoChecklist {
  const total = PASSOS_FOTO.length;
  const estado = (['captura', 'tremida', 'boa'] as const).find((e) => e === q.estado) ?? 'tremida';
  return {
    passo: num(q.passo, 1, 1, total),
    total,
    estado,
    marcadas: num(q.marcadas, 0, 0, total),
    refeitas: num(q.refeitas, 0, 0, 99),
  };
}

function href(p: PassoChecklist): string {
  return `/campo/checklist?passo=${p.passo}&estado=${p.estado}&marcadas=${p.marcadas}&refeitas=${p.refeitas}`;
}

const CONCLUIR = '/campo/checklist/concluir';

/** Para onde vai cada botão da tela. */
export function acoes(p: PassoChecklist) {
  const seguir = (marcar: boolean) => {
    const marcadas = p.marcadas + (marcar ? 1 : 0);
    if (p.passo >= p.total) return `${CONCLUIR}?marcadas=${marcadas}&refeitas=${p.refeitas}`;
    return href({ ...p, passo: p.passo + 1, estado: 'captura', marcadas });
  };
  return {
    tirarFoto: href({ ...p, estado: 'boa' }),
    tirarDeNovo: href({ ...p, estado: 'captura', refeitas: p.refeitas + 1 }),
    usarESeguir: seguir(false),
    usarMarcada: seguir(true),
    voltar: p.passo > 1 ? href({ ...p, passo: p.passo - 1, estado: 'boa' }) : null,
  };
}

/** Rodapé das fotos, como no artboard: "1 foto refeita no celular · nenhuma foto ruim enviada". */
export function textoRefeitas(p: Pick<PassoChecklist, 'refeitas' | 'marcadas'>): string {
  const refeitas = `${p.refeitas} ${p.refeitas === 1 ? 'foto refeita' : 'fotos refeitas'} no celular`;
  const marcadas =
    p.marcadas === 0
      ? 'nenhuma foto ruim enviada'
      : `${p.marcadas} ${p.marcadas === 1 ? 'marcada' : 'marcadas'} para revisão da gestão`;
  return `${refeitas} · ${marcadas}`;
}
