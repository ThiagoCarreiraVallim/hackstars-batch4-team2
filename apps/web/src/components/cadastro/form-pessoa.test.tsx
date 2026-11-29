import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { filiais, pessoa, setores, setoresGestor } from '@/lib/cadastro/__fixtures__/cadastro';

vi.mock('@/lib/cadastro/acoes', () => ({}));
const { FormPessoa } = await import('./form-pessoa');

const acao = async () => ({ ok: null });

describe('FormPessoa', () => {
  it('nova pessoa: campos de condutor, veículo da filial e cota padrão 120', () => {
    const html = renderToStaticMarkup(
      <FormPessoa
        modo="criar"
        acao={acao}
        filiais={filiais}
        setores={setores}
        veiculos={[
          { id: 'v1', placa: 'ABC1D23', filialId: filiais[0]!.id },
          { id: 'v2', placa: 'OUT0A00', filialId: 'outra' },
        ]}
      />,
    );
    expect(html).toContain('Nível de acesso');
    expect(html).toContain('Gestor de Frota');
    expect(html).toContain('Validade da CNH (mm/aaaa)');
    expect(html).toContain('ABC1D23');
    expect(html).not.toContain('OUT0A00');
    expect(html).toMatch(/name="cota_litros_mes"[^>]*value="120"/);
    expect(html).toContain('Cadastrar pessoa');
    expect(html).toContain('Celulares (WhatsApp do agente)');
    expect(html).toContain('O primeiro é o WhatsApp do agente.');
  });

  it('gestor de filial cadastra só Operação', () => {
    const html = renderToStaticMarkup(
      <FormPessoa modo="criar" acao={acao} filiais={filiais} setores={setores} soOperacao />,
    );
    expect(html).not.toContain('Gestor de Frota');
  });

  it('correção: celulares atuais mascarados e sem veículo/cota', () => {
    const html = renderToStaticMarkup(
      <FormPessoa
        modo="corrigir"
        acao={acao}
        filiais={filiais}
        setores={setores}
        inicial={pessoa}
      />,
    );
    expect(html).toContain('Atuais: (65) •••••-0001');
    expect(html).toContain('value="01/2026"');
    expect(html).not.toContain('Cota de combustível');
    expect(html).toContain('Salvar correção');
  });

  it('gestor de filial: departamentos ativos em checkbox com a dica', () => {
    const html = renderToStaticMarkup(
      <FormPessoa
        modo="corrigir"
        acao={acao}
        filiais={filiais}
        setores={setores}
        setoresGestor={setoresGestor}
        inicial={{ ...pessoa, papel: 'gestor_filial' }}
      />,
    );
    expect(html).toContain('Setores que este gestor acompanha');
    expect(html).toContain('os setores atuais ficam');
    expect(html).toMatch(
      new RegExp(`type="checkbox"[^>]*name="setor_ids"[^>]*value="${setoresGestor[0]!.id}"`),
    );
    expect(html).toContain('Peças');
    expect(html).not.toContain('Validade da CNH');
    const vazio = renderToStaticMarkup(
      <FormPessoa
        modo="criar"
        acao={acao}
        filiais={filiais}
        setores={setores}
        inicial={{ ...pessoa, papel: 'gestor_filial' }}
      />,
    );
    expect(vazio).toContain('Nenhum setor ativo.');
  });
});
