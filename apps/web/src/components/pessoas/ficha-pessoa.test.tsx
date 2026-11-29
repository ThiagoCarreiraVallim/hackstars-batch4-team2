import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fichaPessoaSchema } from '@/lib/operacao-api/api';
import { fichaApi } from '@/lib/operacao-api/__fixtures__/respostas';
import { FichaPessoa, FichaPessoaCarregando, FichaPessoaIndisponivel } from './ficha-pessoa';

const ficha = (extra = {}) => fichaPessoaSchema.parse(fichaApi(extra));
const hrefs = { hrefRevelar: '/pessoas/x?revelar=1', hrefOcultar: '/pessoas/x' };

describe('FichaPessoa', () => {
  it('mostra os dados mascarados da API, telefones, CNH e veículos', () => {
    const html = renderToStaticMarkup(
      <FichaPessoa ficha={ficha()} podeRevelar={false} {...hrefs} />,
    );
    expect(html).toContain('Fulano Teste');
    expect(html).toContain('Operacional · Técnico · Filial Teste');
    expect(html).toContain('***.456.789-**');
    expect(html).toContain('*******8901');
    expect(html).toContain('(66) •••••-0001');
    expect(html).toContain('Principal');
    expect(html).toContain('Não verificado');
    expect(html).toContain('15/08/2030');
    expect(html).toContain('CNH válida');
    expect(html).toContain('TST-1A23');
    expect(html).toContain('Números mascarados (LGPD).');
    expect(html).not.toContain('Ver dados pessoais');
    expect(html).not.toContain('simulad');
  });

  it('com dados_pessoais:ler: botão para ver e para ocultar', () => {
    const fechado = renderToStaticMarkup(<FichaPessoa ficha={ficha()} podeRevelar {...hrefs} />);
    expect(fechado).toContain('Ver dados pessoais');
    expect(fechado).toContain('href="/pessoas/x?revelar=1"');
    const aberto = renderToStaticMarkup(
      <FichaPessoa
        ficha={ficha({ dados_visiveis: true, cpf: '00000000000' })}
        podeRevelar
        {...hrefs}
      />,
    );
    expect(aberto).toContain('Ocultar dados pessoais');
    expect(aberto).not.toContain('Números mascarados');
  });

  it('cadastro vazio: sem telefone, sem documento, sem veículo, inativo ou bloqueado', () => {
    const vazia = ficha({
      telefones: [],
      cpf: null,
      cnh: null,
      cnh_validade: null,
      alerta_cnh: { situacao: 'sem_data', dias: null, motivo: '' },
      veiculos: [],
      posse_atual: null,
      ativo: false,
    });
    const html = renderToStaticMarkup(<FichaPessoa ficha={vazia} podeRevelar={false} {...hrefs} />);
    expect(html).toContain('Nenhum telefone cadastrado.');
    expect(html).toContain('sem CPF');
    expect(html).toContain('sem CNH');
    expect(html).toContain('não informada');
    expect(html).toContain('Cadastro inativo.');
    expect(html).toMatch(/Com o veículo agora<\/dt><dd[^>]*>nenhum/);
    const bloqueada = renderToStaticMarkup(
      <FichaPessoa ficha={ficha({ cadastro_bloqueado: true })} podeRevelar={false} {...hrefs} />,
    );
    expect(bloqueada).toContain('Cadastro bloqueado.');
  });
});

describe('estados sem ficha', () => {
  it('não encontrada, sem permissão, erro e carregando', () => {
    const r = (motivo: 'nao_encontrada' | 'proibido' | 'erro') =>
      renderToStaticMarkup(
        <FichaPessoaIndisponivel
          carga={{ ok: false, motivo, mensagem: 'fora do ar' }}
          hrefTentar="/p"
        />,
      );
    expect(r('nao_encontrada')).toContain('Pessoa não encontrada');
    expect(r('proibido')).toContain('Sem permissão');
    expect(r('erro')).toContain('fora do ar');
    expect(r('erro')).toContain('Tentar de novo');
    expect(renderToStaticMarkup(<FichaPessoaCarregando />)).toContain('Carregando a ficha');
  });
});
