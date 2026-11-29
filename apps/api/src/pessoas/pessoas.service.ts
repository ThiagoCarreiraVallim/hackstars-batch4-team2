import { dentroDoEscopo, formatarCelular, mascararCelular } from '@frota/auth';
import { situacaoVencimento, variantesTelefoneE164 } from '@frota/domain';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Escopo } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { diaIso } from '../comum/datas';
import { revelarDadosPessoais } from '../comum/dados-pessoais';
import { mascararDadosPessoais } from '../comum/lgpd';
import { AuditoriaService } from '../core/auditoria.service';
import { PessoasRepositorio, type LinhaPessoa } from './pessoas.repositorio';
import type {
  AtualizarTelefone,
  ConsultaFicha,
  FichaPessoa,
  NovoTelefone,
  PessoaResposta,
  TelefoneResposta,
} from './pessoas.schema';

/** `telefone` = número que casou (só dígitos, como o WhatsApp manda). */
export function paraPessoa(p: LinhaPessoa, telefone: string | null = p.telefone): PessoaResposta {
  return mascararDadosPessoais({
    id: p.id,
    nome: p.nome,
    telefone: telefone?.replace(/^\+/, '') ?? null,
    email: p.email,
    papel: p.papel,
    filialId: p.filialId,
    cpf: p.cpf,
    cnh: p.cnh,
    cnhValidade: diaIso(p.cnhValidade),
    ativo: p.ativo,
    cadastroBloqueado: p.cadastroBloqueado,
    simulado: p.simulado,
  });
}

/** Na auditoria o número sai só com os 4 últimos dígitos (LGPD). */
export const finalTelefone = (telefone: string) => `***${telefone.slice(-4)}`;

@Injectable()
export class PessoasService {
  constructor(
    private readonly repo: PessoasRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * Quem está falando no WhatsApp (ou entrando no ERP pelo telefone): procura em todos os
   * telefones das pessoas, com e sem o nono dígito. 404 = não cadastrado ou inativo.
   */
  async porTelefone(telefoneE164: string): Promise<PessoaResposta> {
    const achada = await this.repo.porTelefones(variantesTelefoneE164(telefoneE164));
    if (!achada) throw new NotFoundException('Telefone não cadastrado.');
    return paraPessoa(achada.pessoa, achada.telefone);
  }

  /**
   * Telefones da pessoa. Token de serviço (agente): número inteiro em E.164, que o WhatsApp
   * precisa. Sessão de pessoa: só dentro do escopo C4 (ou o próprio cadastro) e mascarado;
   * sem máscara só com `revelar` e `dados_pessoais:ler`, e fica no audit_log.
   */
  async telefones(
    pessoaId: string,
    usuario: Autenticado,
    escopo: Escopo = {},
    revelar = false,
  ): Promise<TelefoneResposta[]> {
    if (usuario.tipo === 'servico') {
      await this.garantirPessoa(pessoaId);
      return this.repo.telefones(pessoaId);
    }
    const pessoa = await this.repo.pessoa(pessoaId);
    const propria = usuario.condutorId !== null && usuario.condutorId === pessoaId;
    if (!pessoa || (!propria && !dentroDoEscopo(pessoa, escopo))) {
      throw new NotFoundException('Pessoa não encontrada.');
    }
    const lista = await this.repo.telefones(pessoaId);
    if (!revelarDadosPessoais(usuario, revelar)) {
      return lista.map((t) => ({ ...t, telefone: mascararCelular(t.telefone) }));
    }
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'pessoa.dados_pessoais_lidos',
      entidade: 'pessoa',
      entidadeId: pessoaId,
      dados: { campos: ['telefones'] },
    });
    return lista;
  }

  async adicionarTelefone(pessoaId: string, dados: NovoTelefone, ator: string, agora = new Date()) {
    await this.garantirPessoa(pessoaId);
    // número de outra pessoa: o UNIQUE recusa e o PgErrosFilter responde 409
    const novo = await this.repo.adicionarTelefone(pessoaId, dados, agora);
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'pessoa.telefone_adicionado',
      entidade: 'pessoa',
      entidadeId: pessoaId,
      dados: {
        telefoneId: novo.id,
        final: finalTelefone(novo.telefone),
        principal: novo.principal,
      },
    });
    return novo;
  }

  async atualizarTelefone(
    pessoaId: string,
    telefoneId: string,
    dados: AtualizarTelefone,
    ator: string,
  ): Promise<TelefoneResposta> {
    const depois = await this.repo.atualizarTelefone(pessoaId, telefoneId, dados);
    if (!depois) throw new NotFoundException('Telefone não encontrado.');
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'pessoa.telefone_atualizado',
      entidade: 'pessoa',
      entidadeId: pessoaId,
      dados: { telefoneId, final: finalTelefone(depois.telefone), ...dados },
    });
    return depois;
  }

  async removerTelefone(pessoaId: string, telefoneId: string, ator: string): Promise<void> {
    const atual = (await this.repo.telefones(pessoaId)).find((t) => t.id === telefoneId);
    if (!atual) throw new NotFoundException('Telefone não encontrado.');
    if (atual.principal) {
      throw new ConflictException('Não dá para remover o principal: marque outro número antes.');
    }
    await this.repo.removerTelefone(pessoaId, telefoneId);
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'pessoa.telefone_removido',
      entidade: 'pessoa',
      entidadeId: pessoaId,
      dados: { telefoneId, final: finalTelefone(atual.telefone) },
    });
  }

  private async garantirPessoa(pessoaId: string) {
    if (!(await this.repo.existe(pessoaId))) throw new NotFoundException('Pessoa não encontrada.');
  }

  /**
   * Ficha da pessoa para a gestão. C4: fora da área da sessão = 404. LGPD: CPF, CNH e
   * telefones mascarados, salvo `revelar` com `dados_pessoais:ler` (fica no audit_log).
   */
  async ficha(
    pessoaId: string,
    { revelar }: ConsultaFicha,
    usuario: Autenticado,
    escopo: Escopo = {},
    agora = new Date(),
  ): Promise<FichaPessoa> {
    const linha = await this.repo.ficha(pessoaId);
    if (!linha || !dentroDoEscopo(linha.pessoa, escopo)) {
      throw new NotFoundException('Pessoa não encontrada.');
    }
    const semMascara = revelarDadosPessoais(usuario, revelar);
    if (semMascara) {
      await this.auditoria.registrar({
        atorId: atorId(usuario),
        acao: 'pessoa.dados_pessoais_lidos',
        entidade: 'pessoa',
        entidadeId: pessoaId,
        dados: { campos: ['cpf', 'cnh', 'telefones'] },
      });
    }
    const { pessoa: p } = linha;
    const documentos = { cpf: p.cpf, cnh: p.cnh };
    return {
      id: p.id,
      nome: p.nome,
      papel: p.papel,
      cargo: p.cargo,
      filialId: p.filialId,
      filial: linha.filial,
      departamentoId: p.departamentoId,
      departamento: linha.departamento,
      ...(semMascara ? documentos : mascararDadosPessoais(documentos)),
      cnhValidade: diaIso(p.cnhValidade),
      alertaCnh: situacaoVencimento(p.cnhValidade, agora, 30),
      ativo: p.ativo,
      cadastroBloqueado: p.cadastroBloqueado,
      telefones: linha.telefones.map((t) => ({
        id: t.id,
        numero: semMascara ? formatarCelular(t.telefone) : mascararCelular(t.telefone),
        principal: t.principal,
        verificado: t.verificado,
      })),
      veiculos: linha.veiculos,
      posseAtual: linha.posseAtual,
      dadosVisiveis: semMascara,
      simulado: p.simulado,
    };
  }
}
