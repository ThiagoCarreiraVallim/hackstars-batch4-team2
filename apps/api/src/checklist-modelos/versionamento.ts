// Regras de aplicação do versionamento do checklist (sem banco): ler perguntas e fotos do
// modelo gravado, aplicar o que a tela mandou e montar as linhas da versão nova. As regras
// `abrir_chamado` do jsonb `checklist_modelos.regras` guardam "abre chamado", a categoria e
// qual resposta é problema (o mesmo formato que o registro do checklist já lê, issue #54).
import {
  POSICAO_FOTO_PAINEL,
  TIPOS_PERGUNTA_CHECKLIST,
  codigoNovaPergunta,
  type ModeloChecklistEditavel,
  type PerguntaModeloChecklist,
  type TipoPerguntaChecklist,
} from '@frota/domain';
import type {
  RegraChecklist,
  checklistBlocos,
  checklistFotosExigidas,
  checklistItens,
  checklistModelos,
} from '@frota/db';
import type {
  ConfiguracaoModelo,
  FotoConfiguracao,
  NovaVersao,
  PerguntaConfiguracao,
} from './checklist-versoes.schema';

/** Bloco criado quando o modelo ainda não tem perguntas Sim/Não. */
export const BLOCO_PERGUNTAS = 'Perguntas';

type Modelo = typeof checklistModelos.$inferSelect;
export type BlocoGravado = Pick<
  typeof checklistBlocos.$inferSelect,
  'id' | 'titulo' | 'ordem' | 'ativo'
>;
export type ItemGravado = Pick<
  typeof checklistItens.$inferSelect,
  'id' | 'blocoId' | 'codigo' | 'rotulo' | 'tipo' | 'obrigatorio' | 'opcoes' | 'ordem' | 'ativo'
>;
export type FotoGravada = Pick<
  typeof checklistFotosExigidas.$inferSelect,
  'id' | 'posicao' | 'rotulo' | 'instrucao' | 'fotosModelo' | 'obrigatoria' | 'ordem' | 'ativo'
>;

/** Uma versão do modelo com blocos, itens e fotos (inclusive os desligados). */
export interface ModeloCompleto extends Pick<
  Modelo,
  | 'id'
  | 'codigo'
  | 'nome'
  | 'descricao'
  | 'categoria'
  | 'obrigatorio'
  | 'periodicidadeDias'
  | 'toleranciaHoras'
  | 'versao'
  | 'ativo'
  | 'regras'
  | 'atualizadoPor'
  | 'criadoEm'
> {
  atualizadoPorNome: string | null;
  blocos: BlocoGravado[];
  itens: ItemGravado[];
  fotos: FotoGravada[];
}

const editavel = (tipo: string): tipo is TipoPerguntaChecklist =>
  (TIPOS_PERGUNTA_CHECKLIST as readonly string[]).includes(tipo);

/** "Abre chamado", categoria e resposta-problema de um item, pela regra `abrir_chamado`. */
export function configuracaoDaRegra(
  regras: RegraChecklist[],
  codigo: string,
  tipo: TipoPerguntaChecklist,
): Pick<PerguntaModeloChecklist, 'abreChamado' | 'categoriaChamado' | 'respostaProblema'> {
  const regra = regras.find((r) => r.entao === 'abrir_chamado' && r.se.item === codigo);
  return {
    abreChamado: Boolean(regra?.alvo),
    categoriaChamado: regra?.alvo ?? null,
    respostaProblema: tipo === 'sim_nao' ? (regra?.se.resposta === 'nao' ? 'nao' : 'sim') : null,
  };
}

export function fotosDaConfiguracao(m: ModeloCompleto): FotoConfiguracao[] {
  return [...m.fotos]
    .sort((a, b) => a.ordem - b.ordem)
    .map((f) => ({
      id: f.id,
      posicao: f.posicao,
      rotulo: f.rotulo,
      instrucao: f.instrucao,
      obrigatoria: f.obrigatoria,
      ativo: f.ativo,
      ordem: f.ordem,
      travada: f.posicao === POSICAO_FOTO_PAINEL,
    }));
}

/** Itens Sim/Não e OK/NOK dos blocos ativos, na ordem do bloco e do item. */
export function perguntasDaConfiguracao(m: ModeloCompleto): PerguntaConfiguracao[] {
  const blocos = [...m.blocos].filter((b) => b.ativo).sort((a, b) => a.ordem - b.ordem);
  return blocos.flatMap((b) =>
    m.itens
      .filter((i) => i.blocoId === b.id)
      .sort((x, y) => x.ordem - y.ordem)
      .flatMap((i) => {
        const tipo = i.tipo;
        if (!editavel(tipo)) return [];
        return [
          {
            id: i.id,
            codigo: i.codigo,
            bloco: b.titulo,
            rotulo: i.rotulo,
            tipo,
            ativo: i.ativo,
            ordem: i.ordem,
            ...configuracaoDaRegra(m.regras, i.codigo, tipo),
          },
        ];
      }),
  );
}

export function paraConfiguracao(m: ModeloCompleto): ConfiguracaoModelo {
  return {
    id: m.id,
    codigo: m.codigo,
    nome: m.nome,
    versao: m.versao,
    atualizadoEm: m.criadoEm,
    atualizadoPor: m.atualizadoPor,
    atualizadoPorNome: m.atualizadoPorNome,
    fotos: fotosDaConfiguracao(m),
    perguntas: perguntasDaConfiguracao(m),
  };
}

/** Pergunta da edição com o que a versão nova precisa saber dela. */
export interface PerguntaEditada extends PerguntaModeloChecklist {
  ordem?: number;
}

export interface EdicaoAplicada {
  /** Para validar e comparar (@frota/domain). */
  atual: ModeloChecklistEditavel;
  novo: { fotos: ModeloChecklistEditavel['fotos']; perguntas: PerguntaEditada[] };
  /** Ids que não são desta versão. */
  erros: string[];
}

function editavelDe(m: ModeloCompleto): ModeloChecklistEditavel {
  return {
    fotos: fotosDaConfiguracao(m).map(({ id, posicao, rotulo, ativo }) => ({
      id,
      posicao,
      rotulo,
      ativo,
    })),
    perguntas: perguntasDaConfiguracao(m).map(
      ({ id, rotulo, tipo, ativo, abreChamado, respostaProblema, categoriaChamado }) => ({
        id,
        rotulo,
        tipo,
        ativo,
        abreChamado,
        respostaProblema,
        categoriaChamado,
      }),
    ),
  };
}

/** Aplica o corpo do POST sobre a versão base (o que não veio fica como está). */
export function aplicarEdicao(m: ModeloCompleto, corpo: NovaVersao): EdicaoAplicada {
  const atual = editavelDe(m);
  const erros: string[] = [];
  const fotos = atual.fotos.map((f) => ({ ...f }));
  for (const mudanca of corpo.fotos) {
    const foto = fotos.find((f) => f.id === mudanca.id);
    if (!foto) erros.push('Foto que não é desta versão do checklist.');
    else foto.ativo = mudanca.ativo;
  }
  const perguntas: PerguntaEditada[] = atual.perguntas.map((p) => ({ ...p }));
  for (const mudanca of corpo.perguntas) {
    const base = {
      rotulo: mudanca.rotulo.trim(),
      ativo: mudanca.ativo,
      ...(mudanca.ordem === undefined ? {} : { ordem: mudanca.ordem }),
    };
    if (mudanca.id === null) {
      const abreChamado = mudanca.abreChamado ?? false;
      perguntas.push({
        ...base,
        id: null,
        tipo: 'sim_nao',
        abreChamado,
        categoriaChamado: abreChamado ? (mudanca.categoriaChamado ?? null) : null,
        respostaProblema: mudanca.respostaProblema ?? 'sim',
      });
      continue;
    }
    const pergunta = perguntas.find((p) => p.id === mudanca.id);
    if (!pergunta) {
      erros.push('Pergunta que não é desta versão do checklist.');
      continue;
    }
    const abreChamado = mudanca.abreChamado ?? pergunta.abreChamado;
    const categoria =
      mudanca.categoriaChamado === undefined ? pergunta.categoriaChamado : mudanca.categoriaChamado;
    Object.assign(pergunta, base, {
      abreChamado,
      categoriaChamado: abreChamado ? categoria : null,
      respostaProblema:
        pergunta.tipo === 'sim_nao'
          ? (mudanca.respostaProblema ?? pergunta.respostaProblema ?? 'sim')
          : null,
    });
  }
  return { atual, novo: { fotos, perguntas }, erros };
}

/** Regras da versão nova: troca as `abrir_chamado` dos itens editáveis e mantém as outras. */
export function regrasDaVersao(
  antigas: RegraChecklist[],
  perguntas: (Pick<
    PerguntaModeloChecklist,
    'tipo' | 'abreChamado' | 'respostaProblema' | 'categoriaChamado'
  > & { codigo: string })[],
): RegraChecklist[] {
  const codigos = new Set(perguntas.map((p) => p.codigo));
  const mantidas = antigas.filter((r) => !(r.entao === 'abrir_chamado' && codigos.has(r.se.item)));
  const novas = perguntas.flatMap((p): RegraChecklist[] => {
    const resposta = p.tipo === 'ok_nok' ? 'nok' : (p.respostaProblema ?? 'sim');
    const alvo = p.abreChamado && p.categoriaChamado ? p.categoriaChamado : undefined;
    // sem chamado e com o padrão ("Sim" é problema) não precisa de regra
    if (!alvo && resposta !== 'nao') return [];
    return [
      { se: { item: p.codigo, resposta }, entao: 'abrir_chamado', ...(alvo ? { alvo } : {}) },
    ];
  });
  return [...mantidas, ...novas];
}

export interface PlanoVersao {
  anteriorId: string;
  versaoBase: number;
  modelo: typeof checklistModelos.$inferInsert & { id: string };
  blocos: (typeof checklistBlocos.$inferInsert)[];
  itens: (typeof checklistItens.$inferInsert)[];
  fotos: (typeof checklistFotosExigidas.$inferInsert)[];
}

/**
 * Linhas da versão `versao + 1`: copia blocos, itens (mesmo `codigo`, para as respostas antigas
 * continuarem legíveis) e fotos exigidas (com as fotos-modelo), aplicando a edição. Pergunta
 * nova entra como Sim/Não no bloco das perguntas (criado se não existir).
 */
export function planoNovaVersao(
  m: ModeloCompleto,
  novo: EdicaoAplicada['novo'],
  atorId: string,
  agora: Date,
  novoId: () => string,
): PlanoVersao {
  const modeloId = novoId();
  const idDoBloco = new Map(m.blocos.map((b) => [b.id, novoId()]));
  const blocos: PlanoVersao['blocos'] = m.blocos.map((b) => ({
    id: idDoBloco.get(b.id)!,
    modeloId,
    titulo: b.titulo,
    ordem: b.ordem,
    ativo: b.ativo,
    simulado: false,
  }));
  const porId = new Map(novo.perguntas.filter((p) => p.id).map((p) => [p.id!, p]));
  const itens: PlanoVersao['itens'] = m.itens.map((i) => {
    const p = porId.get(i.id);
    return {
      id: novoId(),
      blocoId: idDoBloco.get(i.blocoId)!,
      codigo: i.codigo,
      rotulo: p ? p.rotulo : i.rotulo,
      tipo: i.tipo,
      obrigatorio: i.obrigatorio,
      opcoes: i.opcoes,
      ordem: p?.ordem ?? i.ordem,
      ativo: p ? p.ativo : i.ativo,
      simulado: false,
    };
  });

  const novas = novo.perguntas.filter((p) => p.id === null);
  const codigos = new Set(m.itens.map((i) => i.codigo));
  const codigosNovos: { codigo: string; pergunta: PerguntaEditada }[] = [];
  if (novas.length) {
    const blocoSimNao = [...m.blocos]
      .sort((a, b) => a.ordem - b.ordem)
      .find((b) => b.ativo && m.itens.some((i) => i.blocoId === b.id && i.tipo === 'sim_nao'));
    let blocoId = blocoSimNao && idDoBloco.get(blocoSimNao.id);
    if (!blocoId) {
      blocoId = novoId();
      const menor = Math.min(0, ...m.blocos.map((b) => b.ordem));
      blocos.push({
        id: blocoId,
        modeloId,
        titulo: BLOCO_PERGUNTAS,
        ordem: menor - 1,
        ativo: true,
        simulado: false,
      });
    }
    let ordem = Math.max(0, ...itens.filter((i) => i.blocoId === blocoId).map((i) => i.ordem ?? 0));
    for (const p of novas) {
      const codigo = codigoNovaPergunta(p.rotulo, codigos);
      codigos.add(codigo);
      codigosNovos.push({ codigo, pergunta: p });
      itens.push({
        id: novoId(),
        blocoId,
        codigo,
        rotulo: p.rotulo,
        tipo: 'sim_nao',
        obrigatorio: true,
        opcoes: null,
        ordem: p.ordem ?? ++ordem,
        ativo: p.ativo,
        simulado: false,
      });
    }
  }

  const codigoDoItem = new Map(m.itens.map((i) => [i.id, i.codigo]));
  const regras = regrasDaVersao(m.regras, [
    ...novo.perguntas
      .filter((p) => p.id !== null)
      .map((p) => ({ ...p, codigo: codigoDoItem.get(p.id!)! })),
    ...codigosNovos.map(({ codigo, pergunta }) => ({ ...pergunta, codigo })),
  ]);

  const fotoAtiva = new Map(novo.fotos.map((f) => [f.id, f.ativo]));
  const fotos: PlanoVersao['fotos'] = m.fotos.map((f) => ({
    id: novoId(),
    modeloId,
    posicao: f.posicao,
    rotulo: f.rotulo,
    instrucao: f.instrucao,
    fotosModelo: f.fotosModelo,
    obrigatoria: f.obrigatoria,
    ordem: f.ordem,
    ativo: fotoAtiva.get(f.id) ?? f.ativo,
    simulado: false,
  }));

  return {
    anteriorId: m.id,
    versaoBase: m.versao,
    modelo: {
      id: modeloId,
      codigo: m.codigo,
      nome: m.nome,
      descricao: m.descricao,
      categoria: m.categoria,
      obrigatorio: m.obrigatorio,
      periodicidadeDias: m.periodicidadeDias,
      toleranciaHoras: m.toleranciaHoras,
      versao: m.versao + 1,
      ativo: true,
      regras,
      atualizadoPor: atorId,
      simulado: false,
      criadoEm: agora,
      atualizadoEm: agora,
    },
    blocos,
    itens,
    fotos,
  };
}
