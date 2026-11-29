// Chamado inventado no formato da API (snake_case) e já convertido (camelCase), para testes.
import { chamadoSchema, type Chamado } from '../api';

export const SHA_FOTO = 'a'.repeat(12) + 'b'.repeat(52);

export function chamadoApi(mudancas: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    veiculo_id: '22222222-2222-4222-8222-222222222222',
    aberto_por: '33333333-3333-4333-8333-333333333333',
    canal: 'whatsapp',
    categoria: 'pneus',
    prioridade: 'media',
    status: 'aberto',
    sla_horas: 72,
    responsavel: null,
    descricao: 'Pneu dianteiro murcho depois da estrada de chão.',
    aberto_em: '2026-11-26T12:00:00.000Z',
    resolvido_em: null,
    id_mensagem: null,
    atendimento_id: null,
    tem_foto: true,
    foto_sha256: SHA_FOTO,
    simulado: true,
    protocolo: 'OS-20261126-0007',
    etapa: 'novo',
    categoria_id: '44444444-4444-4444-8444-444444444444',
    categoria_nome: 'Pneu',
    prazo_dias: 3,
    prazo_em: '2026-11-29T12:00:00.000Z',
    em_tratamento_em: null,
    atrasado: false,
    autor: { pessoa_id: '55555555-5555-4555-8555-555555555555', nome: 'Fulano Teste' },
    placa: 'TST1A23',
    filial_id: null,
    departamento_id: null,
    evidencias: [
      {
        id: '66666666-6666-4666-8666-666666666666',
        tipo: 'foto',
        nome: 'pneu.jpg',
        sha256: SHA_FOTO,
        mimetype: 'image/jpeg',
        tamanho_bytes: 1234,
        criado_em: '2026-11-26T12:00:05.000Z',
      },
    ],
    historico: [
      {
        em: '2026-11-26T12:00:00.000Z',
        ator_nome: 'Fulano Teste',
        de_etapa: null,
        para_etapa: 'novo',
        responsavel: null,
        texto: 'Aberto por WhatsApp com 1 evidência',
      },
    ],
    ...mudancas,
  };
}

export function chamado(mudancas: Record<string, unknown> = {}): Chamado {
  return chamadoSchema.parse(chamadoApi(mudancas));
}
