import { variantesTelefoneE164 } from '@frota/domain';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { diaIso } from '../comum/datas';
import { mascararDadosPessoais } from '../comum/lgpd';
import { AuditoriaService } from '../core/auditoria.service';
import { PessoasRepositorio, type LinhaPessoa } from './pessoas.repositorio';
import type {
  AtualizarTelefone,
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

  async telefones(pessoaId: string): Promise<TelefoneResposta[]> {
    await this.garantirPessoa(pessoaId);
    return this.repo.telefones(pessoaId);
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
}
