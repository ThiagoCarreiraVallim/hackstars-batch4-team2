// Resposta de GET /agente/assinaturas (snake_case, como a API devolve).
export const RESPOSTA = {
  whatsapp: { telefone: true, consentimento: true },
  assinaturas: [
    {
      tipo: 'semanal_filial',
      titulo: 'Resumo semanal da filial',
      descricao: 'Gasto da semana contra a anterior.',
      ativo: true,
      horario: '08:00',
      dia: 1,
      agenda: 'Toda segunda às 08:00',
      disponivel: true,
      ultimo_envio_em: '2026-11-23T12:00:10.000Z',
    },
  ],
};
