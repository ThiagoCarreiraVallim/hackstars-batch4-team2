// Cadastro (#44, protótipo v14): Novo cadastro, correção de pessoas e de veículos, registro
// de mudanças e download do CRLV. Toda correção grava `cadastro.corrigido` no audit_log com
// antes e depois, sem CPF e sem telefone completo (só mascarado).
import { can, mascararCelular } from '@frota/auth';
import {
  ROTULO_NIVEL,
  dataParaMesAno,
  formasDaPlaca,
  pendenciasPessoa,
  variantesTelefoneE164,
  type NivelCadastro,
} from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Armazenamento } from '../armazenamento/armazenamento';
import { escopoDaSessao } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AcessosService } from '../acessos/acessos.service';
import { podeVerDadosPessoais } from '../comum/dados-pessoais';
import { AuditoriaService } from '../core/auditoria.service';
import {
  CadastroRepositorio,
  type DadosPessoa,
  type DadosVeiculo,
  type EventoRegistro,
  type PessoaCadastro,
  type VeiculoCadastro,
} from './cadastro.repositorio';
import {
  MSG_SETOR_DO_GESTOR,
  type CorrigirPessoa,
  type CorrigirVeiculo,
  type CriarPessoa,
  type CriarVeiculoCadastro,
  type FiltrosPessoas,
  type FiltrosVeiculosCadastro,
} from './cadastro.schema';
import { SetoresDoGestor } from './setores.port';

export const AVISO_SEM_ACESSO = 'Pessoa cadastrada, mas o acesso não foi criado. Use Criar acesso.';
export const AVISO_PAPEL =
  'Cadastro corrigido, mas o nível de acesso no Logto não mudou. Tente de novo.';

/** Correção (abas Pessoas e Veículos): só a gestão de frota. */
export function podeCorrigir(u: Autenticado): boolean {
  return can({ scopes: u.escopos, roles: u.papeis }, 'veiculos:editar');
}

/** Novo cadastro: gestão de frota e, na própria filial, o gestor de filial (v14). */
export function podeCadastrar(u: Autenticado): boolean {
  return podeCorrigir(u) || u.papel === 'gestor_filial';
}

/** Filiais que o ator enxerga; undefined = todas. Gestor de filial: só a dele. */
export function filiaisDoAtor(u: Autenticado): string[] | undefined {
  const escopo = escopoDaSessao(u);
  if (u.papel === 'gestor_filial' && !podeCorrigir(u)) {
    return escopo.filialIds ?? (u.filialId ? [u.filialId] : []);
  }
  return escopo.filialIds;
}

const mesAno = (d: Date | null) => (d ? dataParaMesAno(d) : null);

export function frotaDe(v: Pick<VeiculoCadastro, 'contrato' | 'vinculoPrime'>) {
  if (v.contrato) return v.contrato === 'proprio' ? 'propria' : 'locada';
  return v.vinculoPrime && v.vinculoPrime !== 'proprio' ? 'locada' : 'propria';
}

export function itemPessoa(p: PessoaCadastro, agora: Date) {
  const pend = pendenciasPessoa(p, agora);
  return {
    id: p.id,
    nome: p.nome,
    cargo: p.cargo,
    papel: p.papel,
    nivel: ROTULO_NIVEL[p.papel as NivelCadastro] ?? p.papel,
    filialId: p.filialId,
    filial: p.filial,
    setorId: p.setorId,
    setor: p.setor,
    /** Sempre mascarados (LGPD). */
    celulares: p.telefones.map(mascararCelular),
    cnhValidade: mesAno(p.cnhValidade),
    cnhVencida: pend.cnhVencida,
    semCelular: pend.semCelular,
    situacao: p.ativo ? ('ativo' as const) : ('inativo' as const),
    temAcesso: p.logtoId !== null,
  };
}

export function itemVeiculo(v: VeiculoCadastro) {
  return {
    id: v.id,
    placa: v.placa,
    marca: v.marca,
    modelo: v.modelo,
    tipo: v.tipo,
    combustivel: v.combustivel,
    capacidadeTanqueL: v.capacidadeTanqueL,
    filialId: v.filialId,
    filial: v.filial,
    setorId: v.setorId,
    setor: v.setor,
    frota: frotaDe(v),
    contrato: v.contrato,
    kmAtual: v.kmAtual,
    condutorId: v.condutorId,
    condutor: v.condutor,
    cotaLitrosMes: v.cotaLitrosMes,
    crlvDisponivel: v.crlvDisponivel,
    crlvValidade: mesAno(v.crlvValidade),
    situacao: v.situacao,
  };
}

/** { campo: { antes, depois } } só do que mudou. */
export function mudancas<T extends object>(antes: T, depois: T, campos: (keyof T)[]) {
  const saida: Record<string, { antes: unknown; depois: unknown }> = {};
  for (const c of campos) {
    if (JSON.stringify(antes[c]) !== JSON.stringify(depois[c])) {
      saida[c as string] = { antes: antes[c], depois: depois[c] };
    }
  }
  return saida;
}

const CAMPOS_PESSOA = [
  'nome',
  'cargo',
  'papel',
  'filialId',
  'setorId',
  'celulares',
  'cnhValidade',
] as const;
const CAMPOS_VEICULO = [
  'placa',
  'marca',
  'modelo',
  'tipo',
  'combustivel',
  'capacidadeTanqueL',
  'filialId',
  'setorId',
  'contrato',
  'kmAtual',
  'crlvDisponivel',
  'crlvValidade',
] as const;

/** Frase do registro: nomes e placa, nunca celular, CPF ou CNH. */
export function textoDoRegistro(e: EventoRegistro): string {
  const ator = e.ator ?? 'sistema';
  const pessoa = e.pessoa ?? 'pessoa removida';
  const placa = e.placa ?? 'veículo removido';
  const dados = (e.dados ?? {}) as { papel?: string };
  switch (e.acao) {
    case 'pessoa.cadastrada': {
      const nivel = ROTULO_NIVEL[dados.papel as NivelCadastro];
      return `Cadastro de ${pessoa}${nivel ? ` (${nivel})` : ''} por ${ator}`;
    }
    case 'veiculo.cadastrado':
      return `Veículo ${placa} cadastrado por ${ator}`;
    case 'cadastro.corrigido':
      return e.entidade === 'veiculo'
        ? `Veículo ${placa} corrigido por ${ator}`
        : `Cadastro de ${pessoa} corrigido por ${ator}`;
    case 'acesso.criado':
      return `Acesso de ${pessoa} criado por ${ator}`;
    case 'acesso.senha_resetada':
      return `Senha de ${pessoa} resetada por ${ator}`;
    case 'veiculo.crlv_baixado':
      return `CRLV do ${placa} baixado por ${ator}`;
    default:
      return `${e.acao} por ${ator}`;
  }
}

@Injectable()
export class CadastroService {
  constructor(
    private readonly repo: CadastroRepositorio,
    private readonly acessos: AcessosService,
    private readonly setores: SetoresDoGestor,
    private readonly auditoria: AuditoriaService,
    private readonly armazenamento: Armazenamento,
  ) {}

  private exigirCadastro(u: Autenticado, papel: string, filialId: string) {
    if (!podeCadastrar(u)) throw new ForbiddenException('Seu perfil não faz cadastros.');
    if (podeCorrigir(u)) return;
    const filiais = filiaisDoAtor(u) ?? [];
    if (papel !== 'condutor' || !filiais.includes(filialId)) {
      throw new ForbiddenException('Você só cadastra condutores e veículos da sua filial.');
    }
  }

  /** GET /cadastro/resumo: base de condutores importada do Prime. */
  async resumo(u: Autenticado, agora = new Date()) {
    if (!podeCadastrar(u)) throw new ForbiddenException('Seu perfil não faz cadastros.');
    const r = await this.repo.resumo(filiaisDoAtor(u), agora);
    return {
      condutoresTotal: r.total,
      ativos: r.ativos,
      inativos: r.total - r.ativos,
      ativosSemCelular: r.ativosSemCelular,
      ativosSemCelularPct: r.ativos ? Math.round((r.ativosSemCelular / r.ativos) * 100) : 0,
      ativosCnhVencida: r.ativosCnhVencida,
      unidades: r.unidades,
      atualizadoEm: r.atualizadoEm?.toISOString() ?? null,
    };
  }

  async listarPessoas(f: FiltrosPessoas, u: Autenticado, agora = new Date()) {
    const filialIds = filiaisDoAtor(u);
    const [{ itens, total }, pendencias] = await Promise.all([
      this.repo.listarPessoas(
        {
          filialIds,
          busca: f.busca || undefined,
          pendencia: f.pendencia,
          limite: f.porPagina,
          offset: (f.pagina - 1) * f.porPagina,
        },
        agora,
      ),
      this.repo.contarPendencias(filialIds, agora),
    ]);
    return {
      itens: itens.map((p) => itemPessoa(p, agora)),
      total,
      pagina: f.pagina,
      porPagina: f.porPagina,
      pendencias,
    };
  }

  /** 409 se algum celular (ou a variante com/sem o nono dígito) já é de outra pessoa. */
  private async conferirCelulares(telefones: string[], u: Autenticado, excetoPessoaId?: string) {
    const variantes = [...new Set(telefones.flatMap((t) => variantesTelefoneE164(t)))];
    const [dono] = await this.repo.donosDosTelefones(variantes, excetoPessoaId);
    if (!dono) return;
    const quem = podeVerDadosPessoais(u) ? dono.nome : 'outra pessoa';
    throw new ConflictException(`O celular ${mascararCelular(dono.telefone)} já é de ${quem}.`);
  }

  async criarPessoa(d: CriarPessoa, u: Autenticado, agora = new Date()) {
    this.exigirCadastro(u, d.papel, d.filialId);
    await this.conferirCelulares(d.celulares, u);
    const gestor = d.papel === 'gestor_filial';
    // C4: setores do gestor são departamentos; `setorId` segue sendo a subunidade da pessoa
    const setorIds = gestor ? [...new Set(d.setorIds)] : [];
    if (gestor) await this.setores.validar(setorIds);
    const condutor = d.papel === 'condutor';
    const pessoaId = await this.repo.criarPessoa(
      {
        nome: d.nome,
        cargo: d.cargo,
        papel: d.papel,
        filialId: d.filialId,
        setorId: d.setorId ?? null,
        telefones: d.celulares,
        cnhValidade: d.cnhValidade,
        cotaLitrosMes: condutor ? (d.cotaLitrosMes ?? 120) : d.cotaLitrosMes,
        veiculoId: condutor ? d.veiculoId : null,
      },
      agora,
    );
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'pessoa.cadastrada',
      entidade: 'condutor',
      entidadeId: pessoaId,
      dados: {
        papel: d.papel,
        filialId: d.filialId,
        celulares: d.celulares.length,
        veiculoId: condutor ? d.veiculoId : null,
      },
    });
    const base = { pessoaId, nome: d.nome, papel: d.papel };
    const resposta = await this.acessos.criarAcesso(pessoaId, u).then(
      (acesso) => ({
        ...base,
        senhaTemporaria: acesso.senhaTemporaria as string | null,
        telefones: acesso.telefones,
      }),
      () => ({
        ...base,
        senhaTemporaria: null,
        telefones: d.celulares.map(mascararCelular),
        aviso: AVISO_SEM_ACESSO,
      }),
    );
    // depois do acesso: criarAcesso sincroniza a linha em `usuarios` que recebe os setores
    if (gestor) await this.definirSetores(pessoaId, setorIds, u);
    return resposta;
  }

  private async definirSetores(pessoaId: string, setorIds: string[], u: Autenticado) {
    const pessoa = await this.repo.pessoa(pessoaId);
    await this.setores.definir(
      { pessoaId, usuarioId: pessoa?.usuarioId ?? null },
      setorIds,
      atorId(u),
    );
  }

  async corrigirPessoa(id: string, d: CorrigirPessoa, u: Autenticado, agora = new Date()) {
    const antes = await this.repo.pessoa(id);
    if (!antes) throw new NotFoundException('Pessoa não encontrada.');
    if (d.celulares) await this.conferirCelulares(d.celulares, u, id);
    const papel = d.papel ?? antes.papel;
    const mudar: Partial<DadosPessoa> = {
      ...(d.nome !== undefined && { nome: d.nome }),
      ...(d.cargo !== undefined && { cargo: d.cargo }),
      ...(d.papel !== undefined && { papel: d.papel }),
      ...(d.filialId !== undefined && { filialId: d.filialId }),
      ...(d.setorId !== undefined && { setorId: d.setorId }),
      ...(d.celulares !== undefined && { telefones: d.celulares }),
      ...(d.cnhValidade !== undefined && { cnhValidade: d.cnhValidade }),
    };
    const virouGestor = papel === 'gestor_filial' && antes.papel !== 'gestor_filial';
    if (virouGestor && !d.setorIds?.length) {
      throw new UnprocessableEntityException(MSG_SETOR_DO_GESTOR);
    }
    const setorIds =
      papel === 'gestor_filial' && d.setorIds?.length ? [...new Set(d.setorIds)] : [];
    if (setorIds.length) await this.setores.validar(setorIds);
    await this.repo.corrigirPessoa(id, mudar, agora);
    let aviso: string | undefined;
    if (d.papel && d.papel !== antes.papel) {
      aviso = await this.acessos.trocarPapel(id, d.papel).then(
        () => undefined,
        () => AVISO_PAPEL,
      );
    }
    if (setorIds.length) await this.definirSetores(id, setorIds, u);
    const depois = (await this.repo.pessoa(id))!;
    const [a, b] = [itemPessoa(antes, agora), itemPessoa(depois, agora)];
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'cadastro.corrigido',
      entidade: 'condutor',
      entidadeId: id,
      dados: { campos: mudancas(a, b, [...CAMPOS_PESSOA]) },
    });
    return { ...b, ...(aviso && { aviso }) };
  }

  async listarVeiculos(f: FiltrosVeiculosCadastro, u: Autenticado) {
    const { itens, total } = await this.repo.listarVeiculos({
      filialIds: filiaisDoAtor(u),
      busca: f.busca || undefined,
      limite: f.porPagina,
      offset: (f.pagina - 1) * f.porPagina,
    });
    return { itens: itens.map(itemVeiculo), total, pagina: f.pagina, porPagina: f.porPagina };
  }

  private async conferirPlaca(placa: string, excetoId?: string) {
    if (await this.repo.veiculoComPlaca(formasDaPlaca(placa), excetoId)) {
      throw new ConflictException('Esta placa já está cadastrada.');
    }
  }

  async criarVeiculo(d: CriarVeiculoCadastro, u: Autenticado, agora = new Date()) {
    this.exigirCadastro(u, 'condutor', d.filialId);
    await this.conferirPlaca(d.placa);
    const id = await this.repo.criarVeiculo(d, agora);
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'veiculo.cadastrado',
      entidade: 'veiculo',
      entidadeId: id,
      dados: {
        placa: d.placa,
        filialId: d.filialId,
        contrato: d.contrato,
        cotaLitrosMes: d.cotaLitrosMes,
        crlvDisponivel: d.crlvDisponivel,
      },
    });
    return itemVeiculo((await this.repo.veiculo(id))!);
  }

  async corrigirVeiculo(id: string, d: CorrigirVeiculo, u: Autenticado, agora = new Date()) {
    const antes = await this.repo.veiculo(id);
    if (!antes) throw new NotFoundException('Veículo não encontrado.');
    if (d.placa && d.placa !== antes.placa) await this.conferirPlaca(d.placa, id);
    const mudar: Partial<DadosVeiculo> = { ...d };
    if (mudar.contrato === antes.contrato) delete mudar.contrato;
    if (mudar.crlvDisponivel && mudar.crlvValidade === undefined && !antes.crlvValidade) {
      throw new BadRequestException('Validade do CRLV no formato mm/aaaa.');
    }
    await this.repo.corrigirVeiculo(id, mudar, agora);
    const depois = (await this.repo.veiculo(id))!;
    const [a, b] = [itemVeiculo(antes), itemVeiculo(depois)];
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'cadastro.corrigido',
      entidade: 'veiculo',
      entidadeId: id,
      dados: { campos: mudancas(a, b, [...CAMPOS_VEICULO]) },
    });
    return b;
  }

  async registro(limite: number) {
    const eventos = await this.repo.registro(limite);
    return eventos.map((e) => ({
      ocorridoEm: e.ocorridoEm.toISOString(),
      texto: textoDoRegistro(e),
    }));
  }

  /** GET /veiculos/:id/crlv/arquivo: gestão de frota, ou CRLV liberado ao condutor/gestor. */
  async arquivoCrlv(veiculoId: string, u: Autenticado) {
    const v = await this.repo.veiculo(veiculoId);
    if (!v) throw new NotFoundException('Veículo não encontrado.');
    const daArea =
      u.condutorId === v.condutorId ||
      (u.papel === 'gestor_filial' && (filiaisDoAtor(u) ?? []).includes(v.filialId));
    if (!podeCorrigir(u) && !(v.crlvDisponivel && daArea)) {
      throw new ForbiddenException('O CRLV deste veículo não está liberado para você.');
    }
    const doc = await this.repo.arquivoCrlv(veiculoId);
    const conteudo = doc ? await this.armazenamento.ler(doc.url) : null;
    if (!doc || !conteudo)
      throw new NotFoundException('O CRLV deste veículo ainda não foi enviado.');
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'veiculo.crlv_baixado',
      entidade: 'veiculo',
      entidadeId: veiculoId,
    });
    const mimetype = doc.mimetype ?? 'application/pdf';
    const extensao = mimetype === 'application/pdf' ? 'pdf' : (mimetype.split('/')[1] ?? 'bin');
    return { conteudo, mimetype, nome: `CRLV-${v.placa}.${extensao}` };
  }
}
