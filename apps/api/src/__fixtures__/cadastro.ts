// Dublê do /cadastro (#44): repositório em memória com pessoas e veículos simulados.
import { cnhVencida } from '@frota/domain';
import {
  CadastroRepositorio,
  type DadosPessoa,
  type DadosVeiculo,
  type EventoRegistro,
  type FiltroPessoas,
  type FiltroVeiculos,
  type NovaPessoa,
  type NovoVeiculo,
  type PessoaCadastro,
  type VeiculoCadastro,
} from '../cadastro/cadastro.repositorio';
import { FILIAL_A } from './acessos';

export function pessoaCadastro(extra: Partial<PessoaCadastro> & { id: string }): PessoaCadastro {
  return {
    nome: 'Pessoa Simulada',
    cargo: 'Técnico',
    papel: 'condutor',
    filialId: FILIAL_A,
    filial: 'Filial Simulada',
    setorId: null,
    setor: 'Serviços',
    ativo: true,
    cnhValidade: null,
    telefones: ['+5565999990001'],
    usuarioId: null,
    logtoId: null,
    ...extra,
  };
}

export function veiculoCadastro(extra: Partial<VeiculoCadastro> & { id: string }): VeiculoCadastro {
  return {
    placa: 'TST1A23',
    marca: 'Fiat',
    modelo: 'Strada',
    tipo: 'caminhonete',
    combustivel: 'flex',
    capacidadeTanqueL: 55,
    filialId: FILIAL_A,
    filial: 'Filial Simulada',
    setorId: null,
    setor: null,
    contrato: 'proprio',
    vinculoPrime: null,
    kmAtual: 1000,
    condutorId: null,
    condutor: null,
    cotaLitrosMes: null,
    crlvDisponivel: false,
    crlvValidade: null,
    situacao: 'ativo',
    ...extra,
  };
}

export class CadastroRepositorioFalso extends CadastroRepositorio {
  pessoas: PessoaCadastro[] = [];
  veiculos: VeiculoCadastro[] = [];
  eventos: EventoRegistro[] = [];
  crlvs = new Map<string, { url: string; mimetype: string | null }>();
  base = { total: 0, ativos: 0, ativosSemCelular: 0, ativosCnhVencida: 0, unidades: 0 };
  filtrosPessoas: FiltroPessoas[] = [];
  private seq = 0;

  private novoId(prefixo: string) {
    this.seq += 1;
    return `${prefixo}f000000-0000-4000-8000-${String(this.seq).padStart(12, '0')}`;
  }

  async resumo() {
    return { ...this.base, atualizadoEm: new Date('2026-11-28T12:00:00Z') };
  }

  private daArea(filialIds?: string[]) {
    return this.pessoas.filter((p) => !filialIds || filialIds.includes(p.filialId));
  }

  async listarPessoas(f: FiltroPessoas, agora: Date) {
    this.filtrosPessoas.push(f);
    const itens = this.daArea(f.filialIds).filter(
      (p) =>
        (!f.busca || p.nome.toLowerCase().includes(f.busca.toLowerCase())) &&
        (f.pendencia !== 'sem_celular' ||
          (p.ativo && p.papel === 'condutor' && !p.telefones.length)) &&
        (f.pendencia !== 'cnh_vencida' || cnhVencida(p.cnhValidade, agora)),
    );
    return { itens: itens.slice(f.offset, f.offset + f.limite), total: itens.length };
  }

  async contarPendencias(filialIds: string[] | undefined, agora: Date) {
    const ps = this.daArea(filialIds);
    const sem = (p: PessoaCadastro) => p.ativo && p.papel === 'condutor' && !p.telefones.length;
    const venc = (p: PessoaCadastro) => cnhVencida(p.cnhValidade, agora);
    return {
      semCelular: ps.filter(sem).length,
      cnhVencida: ps.filter(venc).length,
      comPendencia: ps.filter((p) => sem(p) || venc(p)).length,
    };
  }

  async pessoa(id: string) {
    const p = this.pessoas.find((x) => x.id === id);
    return p ? { ...p } : null;
  }

  async donosDosTelefones(telefones: string[], excetoPessoaId?: string) {
    return this.pessoas
      .filter((p) => p.id !== excetoPessoaId)
      .flatMap((p) =>
        p.telefones
          .filter((t) => telefones.includes(t))
          .map((telefone) => ({ telefone, pessoaId: p.id, nome: p.nome })),
      );
  }

  async criarPessoa(d: NovaPessoa) {
    const id = this.novoId('c');
    this.pessoas.push(
      pessoaCadastro({ id, ...d, filial: 'Filial Simulada', setor: null, cargo: d.cargo }),
    );
    if (d.veiculoId) {
      const v = this.veiculos.find((x) => x.id === d.veiculoId);
      if (v) Object.assign(v, { condutorId: id, condutor: d.nome });
    }
    return id;
  }

  async corrigirPessoa(id: string, d: Partial<DadosPessoa>) {
    const p = this.pessoas.find((x) => x.id === id);
    if (p) Object.assign(p, d);
  }

  async listarVeiculos(f: FiltroVeiculos) {
    const itens = this.veiculos.filter(
      (v) =>
        (!f.filialIds || f.filialIds.includes(v.filialId)) &&
        (!f.busca || v.placa.includes(f.busca.toUpperCase())),
    );
    return { itens: itens.slice(f.offset, f.offset + f.limite), total: itens.length };
  }

  async veiculo(id: string) {
    const v = this.veiculos.find((x) => x.id === id);
    return v ? { ...v } : null;
  }

  async veiculoComPlaca(placas: string[], excetoId?: string) {
    return this.veiculos.find((v) => placas.includes(v.placa) && v.id !== excetoId)?.id ?? null;
  }

  async criarVeiculo(d: NovoVeiculo) {
    const id = this.novoId('d');
    this.veiculos.push(veiculoCadastro({ id, ...d }));
    return id;
  }

  async corrigirVeiculo(id: string, d: Partial<DadosVeiculo>) {
    const v = this.veiculos.find((x) => x.id === id);
    if (v) Object.assign(v, d);
  }

  async registro(limite: number) {
    return this.eventos.slice(0, limite);
  }

  async arquivoCrlv(veiculoId: string) {
    return this.crlvs.get(veiculoId) ?? null;
  }
}
