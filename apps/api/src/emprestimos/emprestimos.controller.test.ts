// Fluxo ponta a ponta do empréstimo (HTTP, sem banco): pedir → autorizar → designar saída →
// checklist de saída (checklist + posse) → devolver → checklist de devolução (fecha a posse,
// km rodados, combustível e problema novo), com as permissões e os avisos C1.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AvisosEmprestimoFalso,
  ChecklistsDoEmprestimoFalso,
  EmprestimosRepositorioFalso,
  FOTO,
  IDS,
} from '../__fixtures__/emprestimos';
import { criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { AvisosEmprestimo } from './avisos.port';
import { ChecklistsDoEmprestimo } from './checklists.port';
import { EmprestimosModule } from './emprestimos.module';
import { EmprestimosRepositorio } from './emprestimos.repositorio';

const P = IDS.pessoas;
const D = IDS.deptos;
const V = IDS.veiculos;
const bearer = (sub: string, papel: string) => `Bearer jwt:${sub}:${papel}`;
const MARTA = bearer('sub-marta', 'gestor_filial');
const PAULO = bearer('sub-paulo', 'gestor_filial');
const ANA = bearer('sub-ana', 'gestao_frota');
const JOAO = bearer('sub-joao', 'condutor');
const CARLOS = bearer('sub-carlos', 'condutor');
const BIA = bearer('sub-bia', 'condutor');

const respostasOk = [
  { item: 'dano_lataria', valor: 'nao' },
  { item: 'pneus_ok', valor: 'sim' },
];
const fotos = [
  { ...FOTO, posicao: 'frente' },
  { ...FOTO, posicao: 'traseira' },
];

describe('EmprestimosController (HTTP)', () => {
  let t: AppModulo;
  let repo: EmprestimosRepositorioFalso;
  let checklists: ChecklistsDoEmprestimoFalso;
  let avisos: AvisosEmprestimoFalso;

  const acoes = () => t.auditoria.registrar.mock.calls.map(([e]) => (e as { acao: string }).acao);

  beforeAll(async () => {
    repo = new EmprestimosRepositorioFalso();
    checklists = new ChecklistsDoEmprestimoFalso(repo);
    avisos = new AvisosEmprestimoFalso();
    t = await criarAppModulo(EmprestimosModule, [
      [EmprestimosRepositorio, repo],
      [ChecklistsDoEmprestimo, checklists],
      [AvisosEmprestimo, avisos],
    ]);
    const cadastrar = async (
      logtoId: string,
      papel: string,
      condutorId: string,
      setores: string[] = [],
      nome?: string,
    ) => {
      const u = await t.usuarios.salvarDoLogto({
        logtoId,
        nome,
        papel: papel as never,
        papeisLogto: [papel],
        filialId: IDS.filiais.sinop,
        condutorId,
      });
      t.usuarios.setores.set(u.id, setores);
      return u;
    };
    const marta = await cadastrar(
      'sub-marta',
      'gestor_filial',
      P.marta,
      [D.servicos],
      'Marta Silva',
    );
    repo.usuariosMem.set(marta.id, {
      nome: 'Marta Silva',
      pessoaId: P.marta,
      logtoId: 'sub-marta',
    });
    const paulo = await cadastrar(
      'sub-paulo',
      'gestor_filial',
      P.paulo,
      [D.comercial],
      'Paulo Souza',
    );
    repo.usuariosMem.set(paulo.id, {
      nome: 'Paulo Souza',
      pessoaId: P.paulo,
      logtoId: 'sub-paulo',
    });
    await cadastrar('sub-ana', 'gestao_frota', P.ana, [], 'Ana Rocha');
    await cadastrar('sub-joao', 'condutor', P.joao);
    await cadastrar('sub-carlos', 'condutor', P.carlos);
    await cadastrar('sub-bia', 'condutor', P.bia);
  });
  afterAll(() => t.fechar());

  it('fluxo completo, com permissões, histórico, auditoria e avisos', async () => {
    const http = () => t.http();

    // veículos de outros setores, sem empréstimo ativo; o bloqueado vem marcado
    const disp = await http()
      .get(`/emprestimos/veiculos-disponiveis?para_departamento_id=${D.servicos}`)
      .set('Authorization', MARTA)
      .expect(200);
    expect(disp.body.map((v: { placa: string }) => v.placa)).toEqual([
      'TST1A11',
      'TST2B22',
      'TST3C33',
    ]);
    expect(disp.body.find((v: { id: string }) => v.id === V.saveiro)).toMatchObject({
      bloqueado: true,
      departamento: { nome: 'Comercial' },
    });
    // #127: o gestor de frota também pede; a diretoria não entra em empréstimos
    await http().get('/emprestimos/veiculos-disponiveis').set('Authorization', ANA).expect(200);
    await http()
      .get('/emprestimos')
      .set('Authorization', bearer('sub-dir', 'diretoria'))
      .expect(403);
    const equipe = await http()
      .get(`/emprestimos/equipe?departamento_id=${D.servicos}`)
      .set('Authorization', MARTA)
      .expect(200);
    expect(equipe.body.map((p: { nome: string }) => p.nome)).toContain('Carlos Dias');

    const pedido = {
      veiculo_id: V.strada,
      para_departamento_id: D.servicos,
      condutor_id: P.carlos,
      dias: 3,
      motivo: 'Atendimento em campo',
    };
    // a diretoria não pede
    await http()
      .post('/emprestimos')
      .set('Authorization', bearer('sub-dir', 'diretoria'))
      .send(pedido)
      .expect(403);
    // prazo fora de 1 a 365
    const dias = await http()
      .post('/emprestimos')
      .set('Authorization', MARTA)
      .send({ ...pedido, dias: 366 })
      .expect(400);
    expect(JSON.stringify(dias.body)).toContain('Informe de 1 a 365 dias.');
    // veículo bloqueado e pessoa de outra equipe
    const invalido = await http()
      .post('/emprestimos')
      .set('Authorization', MARTA)
      .send({ ...pedido, veiculo_id: V.saveiro, condutor_id: P.bia })
      .expect(400);
    expect(invalido.body.mensagens).toEqual([
      'Veículo bloqueado: o setor dono precisa fazer o checklist semanal antes.',
      'Escolha quem da sua equipe vai usar.',
    ]);
    // fora dos setores dela
    await http()
      .post('/emprestimos')
      .set('Authorization', MARTA)
      .send({ ...pedido, para_departamento_id: D.pecas })
      .expect(403);

    const criado = await http()
      .post('/emprestimos')
      .set('Authorization', MARTA)
      .send(pedido)
      .expect(201);
    const id = criado.body.id as string;
    expect(criado.body).toMatchObject({
      codigo: 'EMP-0001',
      situacao: 'solicitado',
      departamento_origem: { nome: 'Comercial' },
      departamento_destino: { nome: 'Serviços' },
      condutor: { nome: 'Carlos Dias' },
      acoes_permitidas: ['cancelar'],
    });
    expect(avisos.enviados.map((a) => a.idEvento)).toEqual([
      `emprestimo:${id}:solicitado:${P.ana}`,
      `emprestimo:${id}:solicitado:${P.paulo}`,
    ]);
    expect(avisos.enviados[0]).toMatchObject({
      tipo: 'emprestimo_atualizado',
      dados: {
        codigo: 'EMP-0001',
        situacao: 'solicitado',
        placa: 'TST1A11',
        papel_destinatario: 'gestao_frota',
        dias: 3,
      },
    });
    const repetido = await http()
      .post('/emprestimos')
      .set('Authorization', MARTA)
      .send(pedido)
      .expect(400);
    expect(repetido.body.mensagens).toEqual(['Este veículo já está em empréstimo.']);

    // a lista do gestor de frota mostra autorizar e recusar
    const lista = await http().get('/emprestimos').set('Authorization', ANA).expect(200);
    expect(lista.body[0].acoes_permitidas).toEqual(['autorizar', 'recusar', 'cancelar']);
    await http().get('/emprestimos').set('Authorization', BIA).expect(403);

    // autorização: só o gestor de frota; recusa sem motivo = 400
    await http()
      .post(`/emprestimos/${id}/autorizacao`)
      .set('Authorization', PAULO)
      .send({ aprovado: true })
      .expect(403);
    const semMotivo = await http()
      .post(`/emprestimos/${id}/autorizacao`)
      .set('Authorization', ANA)
      .send({ aprovado: false })
      .expect(400);
    expect(semMotivo.body.mensagens).toEqual(['Informe o motivo da recusa.']);
    avisos.enviados.length = 0;
    const autorizado = await http()
      .post(`/emprestimos/${id}/autorizacao`)
      .set('Authorization', ANA)
      .send({ aprovado: true })
      .expect(200);
    expect(autorizado.body.situacao).toBe('saida_pendente');
    expect(avisos.enviados.map((a) => [a.pessoaId, a.dados.papel_destinatario])).toEqual([
      [P.marta, 'solicitante'],
      [P.paulo, 'gestor_origem'],
    ]);
    await http()
      .post(`/emprestimos/${id}/autorizacao`)
      .set('Authorization', ANA)
      .send({ aprovado: true })
      .expect(409);

    // designação da saída: só o setor dono, com alguém da equipe dele
    const paraPaulo = await http()
      .get(`/emprestimos/${id}`)
      .set('Authorization', PAULO)
      .expect(200);
    expect(paraPaulo.body.acoes_permitidas).toEqual(['designar_saida']);
    await http()
      .post(`/emprestimos/${id}/designacao`)
      .set('Authorization', MARTA)
      .send({ etapa: 'saida', executor_id: P.joao })
      .expect(403);
    const fora = await http()
      .post(`/emprestimos/${id}/designacao`)
      .set('Authorization', PAULO)
      .send({ etapa: 'saida', executor_id: P.carlos })
      .expect(400);
    expect(fora.body.mensagens).toEqual(['Escolha alguém da equipe do Comercial.']);
    avisos.enviados.length = 0;
    await http()
      .post(`/emprestimos/${id}/designacao`)
      .set('Authorization', PAULO)
      .send({ etapa: 'saida', executor_id: P.joao })
      .expect(200);
    expect(avisos.enviados.map((a) => a.idEvento)).toEqual([
      `emprestimo:${id}:saida_designada:${P.joao}`,
    ]);
    // devolução antes da saída = 409
    await http()
      .post(`/emprestimos/${id}/designacao`)
      .set('Authorization', MARTA)
      .send({ etapa: 'devolucao', executor_id: P.carlos })
      .expect(409);

    // tarefa no app do executor
    const tarefas = await http().get('/emprestimos/tarefas').set('Authorization', JOAO).expect(200);
    expect(tarefas.body).toEqual([
      expect.objectContaining({
        codigo: 'EMP-0001',
        etapa: 'saida',
        km_minimo: 12_345,
        fotos_exigidas: [
          expect.objectContaining({ posicao: 'frente' }),
          expect.objectContaining({ posicao: 'traseira' }),
        ],
        perguntas: [
          expect.objectContaining({ codigo: 'dano_lataria' }),
          expect.objectContaining({ codigo: 'pneus_ok' }),
        ],
      }),
    ]);
    expect(
      (await http().get('/emprestimos/tarefas').set('Authorization', CARLOS).expect(200)).body,
    ).toEqual([]);

    // checklist de saída: só o executor; validação com as mensagens
    const saida = {
      etapa: 'saida',
      km: 12_400,
      nivel_combustivel: 'C',
      respostas: respostasOk,
      fotos,
    };
    await http()
      .post(`/emprestimos/${id}/checklist`)
      .set('Authorization', CARLOS)
      .send(saida)
      .expect(403);
    const ruim = await http()
      .post(`/emprestimos/${id}/checklist`)
      .set('Authorization', JOAO)
      .send({
        ...saida,
        km: 12_000,
        nivel_combustivel: null,
        respostas: [respostasOk[0]],
        fotos: [fotos[1]],
      })
      .expect(400);
    expect(ruim.body.mensagens).toEqual([
      'Falta a foto: Frente.',
      'O hodômetro não pode ser menor que 12.345 km.',
      'Informe o nível de combustível.',
      'Responda: Pneus em bom estado?',
    ]);
    avisos.enviados.length = 0;
    const saiu = await http()
      .post(`/emprestimos/${id}/checklist`)
      .set('Authorization', JOAO)
      .send(saida)
      .expect(200);
    expect(saiu.body.situacao).toBe('emprestado');
    expect(checklists.gravados[0]).toMatchObject({
      veiculoId: V.strada,
      condutorId: P.joao,
      km: 12_400,
    });
    expect(repo.posses).toEqual([
      expect.objectContaining({
        veiculoId: V.strada,
        condutorId: P.carlos,
        kmInicio: 12_400,
        fim: null,
      }),
    ]);
    expect(avisos.enviados.map((a) => [a.pessoaId, a.dados.papel_destinatario])).toEqual([
      [P.marta, 'solicitante'],
      [P.carlos, 'condutor'],
    ]);
    expect(avisos.enviados[0]!.dados.devolucao_prevista).toEqual(expect.any(String));

    // devolução: o setor destino indica quem faz
    await http()
      .post(`/emprestimos/${id}/designacao`)
      .set('Authorization', PAULO)
      .send({ etapa: 'devolucao', executor_id: P.carlos })
      .expect(403);
    await http()
      .post(`/emprestimos/${id}/designacao`)
      .set('Authorization', MARTA)
      .send({ etapa: 'devolucao', executor_id: P.carlos })
      .expect(200);
    const menor = await http()
      .post(`/emprestimos/${id}/checklist`)
      .set('Authorization', CARLOS)
      .send({ ...saida, etapa: 'devolucao', km: 12_399 })
      .expect(400);
    expect(menor.body.mensagens).toEqual(['O hodômetro não pode ser menor que 12.400 km.']);
    avisos.enviados.length = 0;
    await http()
      .post(`/emprestimos/${id}/checklist`)
      .set('Authorization', CARLOS)
      .send({
        etapa: 'devolucao',
        km: 12_798,
        nivel_combustivel: '1/2',
        respostas: [respostasOk[0], { item: 'pneus_ok', valor: 'nao' }],
        observacoes: 'Pneu dianteiro gasto',
        fotos,
      })
      .expect(200);
    expect(repo.posses[0]).toMatchObject({ kmFim: 12_798, fim: expect.any(Date) });
    expect(avisos.enviados.map((a) => [a.pessoaId, a.dados.papel_destinatario])).toEqual([
      [P.paulo, 'gestor_origem'],
      [P.ana, 'gestao_frota'],
      [P.marta, 'solicitante'],
    ]);
    expect(avisos.enviados[0]!.dados).toMatchObject({
      km_rodados: 398,
      problemas_novos: ['Pneus em bom estado?'],
    });

    const detalhe = await http().get(`/emprestimos/${id}`).set('Authorization', MARTA).expect(200);
    expect(detalhe.body).toMatchObject({
      situacao: 'devolvido',
      problema_novo: true,
      saida: {
        km: 12_400,
        nivel_combustivel: 'C',
        fotos: 2,
        por: 'João Lima',
        responsavel: 'Paulo Souza',
      },
      devolucao: {
        km: 12_798,
        nivel_combustivel: '1/2',
        observacoes: 'Pneu dianteiro gasto',
        responsavel: 'Marta Silva',
      },
      diferenca: {
        km_rodados: 398,
        combustivel: 'C → 1/2',
        problemas_novos: ['Pneus em bom estado?'],
      },
    });
    expect(detalhe.body.historico.map((h: { texto: string }) => h.texto)).toEqual([
      'Pedido por Marta (Serviços) para 3 dias.',
      'Autorizado por Ana.',
      'Checklist de saída designado a João por Paulo.',
      'Checklist de saída feito por João · 12.400 km · combustível C.',
      'Checklist de devolução designado a Carlos por Marta.',
      'Checklist de devolução feito · 398 km rodados · problema novo: Pneus em bom estado?',
    ]);
    expect(acoes()).toEqual(
      expect.arrayContaining([
        'emprestimo.solicitado',
        'emprestimo.autorizado',
        'emprestimo.designado',
        'emprestimo.saida_registrada',
        'emprestimo.devolvido',
      ]),
    );
    // id inválido e inexistente
    await http().get('/emprestimos/x').set('Authorization', MARTA).expect(400);
    await http().get(`/emprestimos/${P.bia}`).set('Authorization', MARTA).expect(404);
  });

  it('falha do agente não desfaz a transição; recusa e cancelamento', async () => {
    avisos.falhar = true;
    const r = await t
      .http()
      .post('/emprestimos')
      .set('Authorization', MARTA)
      .send({
        veiculo_id: V.toro,
        para_departamento_id: D.servicos,
        condutor_id: P.carlos,
        dias: 1,
        motivo: 'Visita',
      })
      .expect(201);
    expect(acoes()).toContain('emprestimo.aviso_falhou');
    avisos.falhar = false;
    await t.http().post(`/emprestimos/${r.body.id}/cancelar`).set('Authorization', BIA).expect(403);
    const recusado = await t
      .http()
      .post(`/emprestimos/${r.body.id}/autorizacao`)
      .set('Authorization', ANA)
      .send({ aprovado: false, motivo: 'Veículo vai para revisão' })
      .expect(200);
    expect(recusado.body).toMatchObject({
      situacao: 'recusado',
      motivo_recusa: 'Veículo vai para revisão',
    });
    await t
      .http()
      .post(`/emprestimos/${r.body.id}/cancelar`)
      .set('Authorization', MARTA)
      .expect(409);

    const outro = await t
      .http()
      .post('/emprestimos')
      .set('Authorization', MARTA)
      .send({
        veiculo_id: V.toro,
        para_departamento_id: D.servicos,
        condutor_id: P.carlos,
        dias: 365,
        motivo: 'Projeto',
      })
      .expect(201);
    const cancelado = await t
      .http()
      .post(`/emprestimos/${outro.body.id}/cancelar`)
      .set('Authorization', MARTA)
      .expect(200);
    expect(cancelado.body.situacao).toBe('cancelado');
    expect(acoes()).toEqual(
      expect.arrayContaining(['emprestimo.recusado', 'emprestimo.cancelado']),
    );
  });
});
