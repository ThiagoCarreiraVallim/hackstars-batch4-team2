import { describe, expect, it, vi } from 'vitest';
import {
  AGORA_FICHA,
  BASE_POLO,
  FichaVeiculoRepositorioFalso,
  PESSOA_A,
  PESSOA_B,
  PESSOA_INATIVA,
  pessoa,
} from '../__fixtures__/ficha-veiculo';
import { POLO, UNO } from '../__fixtures__/veiculos';
import type { AuditoriaService } from '../core/auditoria.service';
import {
  FichaVeiculoService,
  cnhSituacao,
  dentroDoEscopo,
  frotaDe,
  inicioDoMesMt,
  paraEvento,
  resumoCrlv,
} from './ficha.service';

function montar() {
  const repo = new FichaVeiculoRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const service = new FichaVeiculoService(repo, auditoria as unknown as AuditoriaService);
  return { repo, auditoria, service };
}

describe('regras de apresentação', () => {
  it('frota: vínculo do Prime manda; sem ele, o contrato', () => {
    expect(frotaDe({ vinculo: 'locado', contrato: 'proprio' })).toBe('locada');
    expect(frotaDe({ vinculo: 'emprestado', contrato: null })).toBe('propria');
    expect(frotaDe({ vinculo: 'proprio', contrato: 'localiza' })).toBe('propria');
    expect(frotaDe({ vinculo: null, contrato: 'localiza' })).toBe('locada');
    expect(frotaDe({ vinculo: null, contrato: null })).toBe('propria');
  });

  it('escopo C4: campo ausente = sem restrição', () => {
    expect(dentroDoEscopo(BASE_POLO, {})).toBe(true);
    expect(dentroDoEscopo(BASE_POLO, { filialIds: [BASE_POLO.filialId] })).toBe(true);
    expect(dentroDoEscopo(BASE_POLO, { filialIds: ['outra'] })).toBe(false);
    expect(dentroDoEscopo(BASE_POLO, { empresaIds: ['x'] })).toBe(false);
    expect(dentroDoEscopo(BASE_POLO, { departamentoIds: [BASE_POLO.departamentoId!] })).toBe(true);
  });

  it('CNH: válida, vence em 30 dias, vencida, sem dado', () => {
    const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
    expect(cnhSituacao(d('2027-06-01'), AGORA_FICHA)).toBe('valida');
    expect(cnhSituacao(d('2026-12-10'), AGORA_FICHA)).toBe('vence_30d');
    expect(cnhSituacao(d('2026-11-01'), AGORA_FICHA)).toBe('vencida');
    expect(cnhSituacao(null, AGORA_FICHA)).toBe('sem_dado');
  });

  it('CRLV: sem arquivo, não liberado e liberado', () => {
    expect(resumoCrlv(undefined, AGORA_FICHA)).toEqual({
      situacao: 'sem_documento',
      vencimento: null,
      situacaoVencimento: 'sem_documento',
    });
    const doc = {
      id: 'd',
      veiculoId: 'v',
      placa: 'RQP3E45',
      vencimento: new Date('2026-12-31T00:00:00Z'),
      exercicio: '2026',
      url: 'documentos/d/x.pdf',
      sha256: 'a'.repeat(64),
      mimetype: 'application/pdf',
      enviadoEm: AGORA_FICHA,
      liberadoCondutor: false,
    };
    expect(resumoCrlv(doc, AGORA_FICHA)).toMatchObject({
      situacao: 'nao_liberado',
      vencimento: '2026-12-31',
      situacaoVencimento: 'vence_em_breve',
    });
    expect(resumoCrlv({ ...doc, liberadoCondutor: true }, AGORA_FICHA).situacao).toBe('liberado');
  });

  it('início do mês em Cuiabá (00:00 MT = 04:00 UTC)', () => {
    expect(inicioDoMesMt(AGORA_FICHA)).toEqual(new Date('2026-11-01T04:00:00Z'));
    expect(inicioDoMesMt(new Date('2026-12-01T02:00:00Z'))).toEqual(
      new Date('2026-11-01T04:00:00Z'),
    );
  });

  it('textos da linha do tempo (auditoria sem os dados)', () => {
    const em = AGORA_FICHA;
    expect(
      paraEvento({
        tipo: 'abastecimento',
        em,
        litros: 42.1,
        posto: 'Posto X',
        valor: 250,
        status: 'aprovado',
        motivoRecusa: null,
      }).texto,
    ).toBe('Abastecimento · 42,1 L · Posto X · R$ 250,00');
    expect(
      paraEvento({
        tipo: 'checklist',
        em,
        nome: 'Pessoa',
        prazoSituacao: 'em_aprovacao',
        revisao: 'pendente',
      }).texto,
    ).toBe('Checklist · Pessoa · em aprovação');
    expect(
      paraEvento({
        tipo: 'checklist',
        em,
        nome: null,
        prazoSituacao: 'no_prazo',
        revisao: 'recusado',
      }).texto,
    ).toBe('Checklist · — · recusado');
    expect(paraEvento({ tipo: 'auditoria', em, acao: 'x.y', ator: null }).texto).toBe('x.y');
    expect(
      paraEvento({ tipo: 'chamado', em, id: 'abcdef12-0000', categoria: 'Freio' }),
    ).toMatchObject({ texto: 'Chamado ABCDEF12 · Freio', href: '/chamados?id=abcdef12-0000' });
  });
});

describe('FichaVeiculoService', () => {
  const gestor = pessoa('gestao_frota');

  it('lista de gestão: frota, condutores, revisão estimada e CRLV', async () => {
    const { service } = montar();
    const lista = await service.gestao({}, gestor, AGORA_FICHA);
    const polo = lista.find((v) => v.id === POLO.id)!;
    expect(polo).toMatchObject({
      frota: 'locada',
      filial: { nome: 'Sinop' },
      departamento: { nome: 'Serviços' },
      condutores: [{ pessoaId: PESSOA_A, principal: true }],
      revisao: { kmAlvo: 20_000, faltaKm: 1_760, dias: 44, kmPorDia: 40, estimado: true },
      crlv: { situacao: 'sem_documento' },
    });
    const uno = lista.find((v) => v.id === UNO.id)!;
    expect(uno).toMatchObject({ frota: 'propria', departamento: null, condutores: [] });
    expect(uno.revisao).toMatchObject({ kmAlvo: 10_000, dias: null, dataEstimada: null });
  });

  it('revisão usa o intervalo do modelo e a revisão programada', async () => {
    const { repo, service } = montar();
    repo.intervalosLinhas = [
      {
        id: 'i',
        marca: 'Fiat',
        modelo: 'Uno',
        intervaloKm: 5_000,
        atualizadoPor: null,
        atualizadoEm: AGORA_FICHA,
      },
    ];
    repo.programados = [{ veiculoId: POLO.id, kmPrevisto: 18_500 }];
    const lista = await service.gestao({}, gestor, AGORA_FICHA);
    expect(lista.find((v) => v.id === UNO.id)!.revisao).toMatchObject({
      kmAlvo: 10_000,
      intervaloKm: 5_000,
    });
    expect(lista.find((v) => v.id === POLO.id)!.revisao).toMatchObject({
      kmAlvo: 18_500,
      base: 'programada',
    });
  });

  it('ficha: km no mês, consumo dos 90 dias e gasto do mês (só aprovados)', async () => {
    const { service } = montar();
    const f = await service.ficha(POLO.id, gestor, AGORA_FICHA);
    expect(f).toMatchObject({
      placa: POLO.placa,
      frota: 'locada',
      kmNoMes: 1_200,
      consumoKmL: 15,
      gastoCombustivelMes: 490,
      abastecimentosMes: 2,
      crlv: { situacao: 'sem_documento', documento: null },
    });
  });

  it('ficha: sem abastecimento no mês = km no mês null; inexistente = 404', async () => {
    const { repo, service } = montar();
    repo.abastecimentosLinhas = [];
    expect((await service.ficha(POLO.id, gestor, AGORA_FICHA)).kmNoMes).toBeNull();
    await expect(
      service.ficha('00000000-0000-4000-8000-000000000000', gestor),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('condutores: telefone mascarado sem dados_pessoais:ler; nunca CPF/CNH', async () => {
    const { service } = montar();
    const [filial] = await service.condutores(
      POLO.id,
      pessoa('gestor_filial', { filialId: POLO.filialId }),
      AGORA_FICHA,
    );
    expect(filial).toMatchObject({
      telefones: ['(65) •••••-0001'],
      cnhSituacao: 'vence_30d',
      cnhValidade: '2026-12-10',
    });
    expect(filial).not.toHaveProperty('cpf');
    expect(filial).not.toHaveProperty('cnh');
    const [frota] = await service.condutores(POLO.id, gestor, AGORA_FICHA);
    expect(frota!.telefones).toEqual(['(65) 99999-0001']);
  });

  it('vincular: troca o conjunto, principal padrão = primeiro, audita só ids', async () => {
    const { repo, auditoria, service } = montar();
    const r = await service.vincular(POLO.id, { condutorIds: [PESSOA_B, PESSOA_A] }, gestor);
    expect(r.map((c) => [c.pessoaId, c.principal])).toEqual([
      [PESSOA_B, true],
      [PESSOA_A, false],
    ]);
    expect(repo.veiculos[0]).toMatchObject({ condutorId: PESSOA_B });
    expect(auditoria.registrar).toHaveBeenCalledWith({
      atorId: 'sub-gestao_frota',
      acao: 'veiculo.condutores_alterados',
      entidade: 'veiculo',
      entidadeId: POLO.id,
      dados: { antes: [PESSOA_A], depois: [PESSOA_B, PESSOA_A], principal: PESSOA_B },
    });
    await service.vincular(POLO.id, { condutorIds: [] }, gestor);
    expect(repo.veiculos[0]).toMatchObject({ condutorId: null });
  });

  it('vincular: pessoa inativa ou inexistente = 422', async () => {
    const { service } = montar();
    await expect(
      service.vincular(POLO.id, { condutorIds: [PESSOA_INATIVA] }, gestor),
    ).rejects.toThrow('Pessoa inativa não pode ser vinculada.');
    await expect(
      service.vincular(POLO.id, { condutorIds: ['00000000-0000-4000-8000-0000000000ff'] }, gestor),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('linha do tempo ordenada do mais novo e cortada no limite', async () => {
    const { service } = montar();
    const eventos = await service.linhaDoTempo(POLO.id, 2, gestor);
    expect(eventos.map((e) => e.tipo)).toEqual(['abastecimento', 'chamado']);
    expect(eventos[0]!.texto).toBe(
      'Abastecimento · 42,1 L · Posto Simulado · R$ 250,00 · bloqueado: Acima da capacidade do tanque',
    );
  });

  it('intervalo de revisão: upsert auditado', async () => {
    const { auditoria, service } = montar();
    const salvo = await service.salvarIntervalo(
      { marca: 'Fiat', modelo: 'Uno', intervaloKm: 7_500 },
      gestor,
      AGORA_FICHA,
    );
    expect(salvo).toMatchObject({ intervaloKm: 7_500, atualizadoPor: 'sub-gestao_frota' });
    expect(await service.intervalos()).toHaveLength(1);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'intervalo_revisao.alterado' }),
    );
  });
});
