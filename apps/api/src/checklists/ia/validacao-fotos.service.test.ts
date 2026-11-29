// Fluxo do worker com repositório em memória e cliente de visão falso (sem AWS). SIMULADO.
import { describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria } from '../../__fixtures__/armazenamento';
import { configTeste } from '../../__fixtures__/config';
import { EvidenciasService } from '../../armazenamento/evidencias.service';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from '../../auth/usuario-atual';
import { AvisoFoto } from './aviso-foto';
import {
  ClienteVisaoFalso,
  analisePainel,
  analiseVazia,
  analiseVeiculo,
} from './__fixtures__/cliente-visao-falso';
import { ValidacaoFotosRepositorioFalso } from './__fixtures__/validacao-fotos-repositorio-falso';
import { ValidacaoFotosService, resumirValidacao } from './validacao-fotos.service';

const CK = 'cc000000-0000-4000-8000-000000000001';
const CONDUTOR = 'c0000000-0000-4000-8000-000000000001';
const T0 = new Date('2026-11-02T13:00:00Z');
const seg = (s: number) => new Date(T0.getTime() + s * 1000);

function montar() {
  const repo = new ValidacaoFotosRepositorioFalso();
  const visao = new ClienteVisaoFalso();
  const armazenamento = new ArmazenamentoMemoria();
  const fetch = vi.fn().mockResolvedValue(new Response('{"aceitos":1,"ignorados":0}'));
  const aviso = new AvisoFoto({ url: 'http://agente', token: 'tok', fetch, log: vi.fn() });
  const avisar = vi.spyOn(aviso, 'avisar');
  const service = new ValidacaoFotosService(
    repo,
    visao,
    new EvidenciasService(armazenamento),
    aviso,
    configTeste(),
  );
  repo.addChecklist({ id: CK, condutorId: CONDUTOR, km: 10_000 });
  repo.telefones.set(CONDUTOR, '+5500999990000');
  /** Foto com conteúdo `conteudo` no storage e a resposta programada no cliente falso. */
  const foto = (
    posicao: string,
    conteudo: string,
    analise = analiseVeiculo('ABC1D23'),
    extra = {},
  ) => {
    const f = repo.addFoto(CK, posicao, extra);
    void armazenamento.salvar(f.chave, Buffer.from(conteudo), f.mimetype, f.sha256);
    visao.programar(conteudo, analise);
    return f;
  };
  return { repo, visao, service, fetch, avisar, foto };
}

const pessoa = (o: Partial<Autenticado>): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-x',
  ...o,
});

describe('ValidacaoFotosService.processarLote', () => {
  it('valida as 5 fotos em lotes de 3, grava, audita e avisa uma vez só', async () => {
    const { repo, visao, service, avisar, fetch, foto } = montar();
    foto('frente', 'frente', analiseVeiculo('ABC-1D23'));
    foto('lateral_direita', 'ld', analiseVeiculo());
    foto('lateral_esquerda', 'le', analiseVeiculo());
    const traseira = foto('traseira', 'tr', analiseVazia());
    foto('painel_hodometro', 'painel', analisePainel('10.050 km'));

    expect(await service.processarLote(T0)).toEqual({ processadas: 3 });
    expect(avisar).not.toHaveBeenCalled(); // ainda há foto pendente
    expect(await service.processarLote(seg(5))).toEqual({ processadas: 2 });
    expect(await service.processarLote(seg(10))).toEqual({ processadas: 0 });
    expect(visao.chamadas).toHaveLength(5);

    expect(repo.foto(traseira.id)).toMatchObject({
      validacaoIa: 'recusada',
      motivo: 'A foto não mostra o veículo. Tire de novo mostrando a traseira.',
      processandoDesde: null,
    });
    expect(repo.fotos.map((f) => f.validacaoIa)).toEqual([
      'aprovada',
      'aprovada',
      'aprovada',
      'recusada',
      'aprovada',
    ]);
    const painel = repo.fotos[4]!;
    expect(painel.motivo).toBe('ok');
    expect(painel.detalhe).toMatchObject({
      km_lido: 10_050,
      km_anterior: null,
      sha256: painel.sha256,
      provedor: 'rekognition',
      qualidade: { brilho: 70, nitidez: 60, contraste: 50 },
    });
    expect(JSON.stringify(painel.detalhe)).not.toContain('10.050 km'); // sem o texto lido

    expect(repo.auditoria.filter((a) => a.acao === 'checklist.foto_validada_ia')).toHaveLength(5);
    expect(repo.auditoria[3]!.dados).toEqual({
      fotoId: traseira.id,
      checklistId: CK,
      situacao: 'recusada',
      codigos: ['sem_veiculo'],
    });

    expect(avisar).toHaveBeenCalledTimes(1);
    expect(avisar.mock.calls[0]![0]).toEqual({
      idEvento: `checklist_foto_reprovada:${CK}:${traseira.id}`,
      pessoaId: CONDUTOR,
      telefone: '+5500999990000',
      dados: {
        placa: 'ABC1D23',
        checklist_id: CK,
        posicoes: ['traseira'],
        motivo: 'A foto não mostra o veículo. Tire de novo mostrando a traseira.',
      },
    });
    expect(fetch).toHaveBeenCalledTimes(1);

    const antes = resumirValidacao((await repo.checklist(CK))!);
    expect(antes).toMatchObject({
      situacao: 'reprovada',
      pendenteDeFoto: true,
      fotosRefazer: ['traseira'],
    });

    // reenvio da traseira (POST /checklists/:id/fotos cria foto nova pendente)
    foto('traseira', 'tr-nova', analiseVeiculo('ABC1D23'));
    expect(resumirValidacao((await repo.checklist(CK))!).situacao).toBe('pendente');
    expect(await service.processarLote(seg(20))).toEqual({ processadas: 1 });
    const depois = resumirValidacao((await repo.checklist(CK))!);
    expect(depois).toMatchObject({ situacao: 'ok', pendenteDeFoto: false, fotosRefazer: [] });
    expect(depois.fotos).toHaveLength(6);
    expect(depois.fotos[3]).toMatchObject({ posicao: 'traseira', situacao: 'reprovada' });
    expect(avisar).toHaveBeenCalledTimes(1);
  });

  it('erro do Rekognition: espera 60 s, 120 s e na 3ª falha fica pendente com ia_indisponivel', async () => {
    const { repo, visao, service, avisar, foto } = montar();
    const f = foto('frente', 'frente');
    visao.falhas = 3;

    await service.processarLote(T0);
    expect(repo.foto(f.id)).toMatchObject({
      tentativas: 1,
      proximaEm: seg(60),
      processandoDesde: null,
    });
    expect(await service.processarLote(seg(59))).toEqual({ processadas: 0 });
    await service.processarLote(seg(60));
    expect(repo.foto(f.id)).toMatchObject({ tentativas: 2, proximaEm: seg(180) });
    await service.processarLote(seg(180));
    expect(repo.foto(f.id)).toMatchObject({
      tentativas: 3,
      validacaoIa: 'pendente',
      motivo: 'ia_indisponivel',
      proximaEm: null,
    });
    expect(await service.processarLote(seg(9999))).toEqual({ processadas: 0 });
    expect(visao.chamadas).toHaveLength(3);
    expect(avisar).not.toHaveBeenCalled();
    const r = resumirValidacao((await repo.checklist(CK))!);
    expect(r.situacao).toBe('pendente');
    expect(r.fotos[0]!.motivos[0]!.codigo).toBe('ia_indisponivel');
  });

  it('seed fica de fora; arquivo grande e HEIC não chamam a AWS e não seguram o aviso', async () => {
    const { repo, visao, service, avisar, foto } = montar();
    const seed = foto('frente', 'seed', analiseVeiculo(), { simulado: true });
    const grande = foto('lateral_direita', 'grande', analiseVeiculo(), {
      tamanhoBytes: 6 * 1024 * 1024,
    });
    const heic = foto('lateral_esquerda', 'heic', analiseVeiculo(), { mimetype: 'image/heic' });
    foto(
      'traseira',
      'tr',
      analiseVeiculo('ABC1D23', { qualidade: { brilho: 5, nitidez: 50, contraste: 50 } }),
    );

    await service.processarLote(T0);
    await service.processarLote(seg(5));
    expect(visao.chamadas).toHaveLength(1);
    expect(repo.foto(seed.id).tentativas).toBe(0);
    expect(repo.foto(grande.id)).toMatchObject({
      validacaoIa: 'pendente',
      motivo: 'arquivo_grande',
    });
    expect(repo.foto(heic.id)).toMatchObject({ motivo: 'formato_nao_suportado' });
    expect(repo.auditoria.filter((a) => a.acao === 'checklist.foto_sem_validacao_ia')).toHaveLength(
      2,
    );
    // o seed (pendente sem motivo) segura o aviso: só fotos não simuladas entram no worker
    expect(avisar).not.toHaveBeenCalled();
    repo.fotos.splice(repo.fotos.indexOf(repo.foto(seed.id)), 1);
    repo.foto(heic.id).motivo = null;
    repo.foto(heic.id).mimetype = 'image/jpeg';
    await service.processarLote(seg(10));
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(avisar.mock.calls[0]![0].dados.posicoes).toEqual(['traseira']);
    expect(avisar.mock.calls[0]![0].dados.motivo).toContain('ilegível');
  });

  it('foto repetida (mesmo SHA-256 do checklist anterior) e km do checklist anterior', async () => {
    const { repo, service, foto } = montar();
    repo.addChecklist({ id: 'anterior', km: 9_000, realizadoEm: new Date('2026-10-26T12:00:00Z') });
    repo.addFoto('anterior', 'frente', {
      sha256: 'e'.repeat(64),
      validacaoIa: 'aprovada',
      motivo: 'ok',
    });
    const repetida = foto('frente', 'frente', analiseVeiculo('ABC1D23'), {
      sha256: 'e'.repeat(64),
    });
    const painel = foto('painel', 'painel', analisePainel('16000'));
    await service.processarLote(T0);
    expect(repo.foto(repetida.id).detalhe!.motivos.map((m) => m.codigo)).toEqual(['foto_repetida']);
    expect(repo.foto(painel.id)).toMatchObject({ validacaoIa: 'alerta' });
    expect(repo.foto(painel.id).detalhe).toMatchObject({ km_lido: 16_000, km_anterior: 9_000 });
    expect(repo.foto(painel.id).detalhe!.motivos.map((m) => m.codigo)).toEqual([
      'km_divergente',
      'salto_km',
    ]);
  });

  it('sem telefone principal não avisa; checklist sumido e erro de banco não derrubam o lote', async () => {
    const { repo, service, avisar, foto } = montar();
    repo.telefones.clear();
    foto('traseira', 'tr', analiseVazia());
    await service.processarLote(T0);
    expect(avisar).not.toHaveBeenCalled();

    const orfa = repo.addFoto('sumiu', 'frente');
    await service.processarLote(seg(5));
    expect(repo.foto(orfa.id).motivo).toBe('arquivo_ausente');

    const outra = foto('frente', 'frente');
    vi.spyOn(repo, 'contexto').mockRejectedValueOnce(new Error('conexão caiu'));
    await service.processarLote(seg(10));
    expect(repo.foto(outra.id)).toMatchObject({ tentativas: 1, proximaEm: seg(70) });
    vi.spyOn(repo, 'adiar').mockRejectedValueOnce(new Error('conexão caiu'));
    vi.spyOn(repo, 'contexto').mockRejectedValueOnce(new Error('conexão caiu'));
    await expect(service.processarLote(seg(70))).resolves.toEqual({ processadas: 1 });
  });
});

describe('ValidacaoFotosService.consultar', () => {
  it('serviço, checklists:ler e o próprio condutor veem; outro condutor 403; inexistente 404', async () => {
    const { service } = montar();
    await expect(service.consultar(CK, SERVICO)).resolves.toMatchObject({
      checklistId: CK,
      danosSugeridos: [],
    });
    await expect(service.consultar(CK, DESENVOLVIMENTO)).resolves.toBeTruthy();
    await expect(
      service.consultar(CK, pessoa({ escopos: ['checklists:ler'] })),
    ).resolves.toBeTruthy();
    await expect(service.consultar(CK, pessoa({ papeis: ['gestao_frota'] }))).resolves.toBeTruthy();
    await expect(
      service.consultar(CK, pessoa({ papeis: ['condutor'], condutorId: CONDUTOR })),
    ).resolves.toBeTruthy();
    await expect(
      service.consultar(CK, pessoa({ papeis: ['condutor'], condutorId: 'outro' })),
    ).rejects.toMatchObject({ status: 403 });
    await expect(service.consultar(CK, pessoa({ papeis: ['condutor'] }))).rejects.toMatchObject({
      status: 403,
    });
    await expect(service.consultar('nao-existe', SERVICO)).rejects.toMatchObject({ status: 404 });
  });

  it('situação agregada: alerta quando não há reprovada nem pendente', async () => {
    const { repo } = montar();
    repo.addFoto(CK, 'frente', { validacaoIa: 'alerta' });
    repo.addFoto(CK, 'painel', { validacaoIa: 'aprovada' });
    expect(resumirValidacao((await repo.checklist(CK))!)).toMatchObject({
      situacao: 'alerta',
      pendenteDeFoto: false,
    });
    repo.addChecklist({ id: 'vazio' });
    expect(resumirValidacao((await repo.checklist('vazio'))!).situacao).toBe('ok');
  });
});
