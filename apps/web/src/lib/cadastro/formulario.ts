// Formulários do /cadastro → corpo da API (snake_case). Valida antes de enviar com as mesmas
// regras de @frota/domain (a API valida de novo, R7) para a tela mostrar as mensagens já.
import { ERRO_MES_ANO, lerCelulares, lerPlaca, mesAnoParaData } from '@frota/domain';

export type Leitura = { ok: true; corpo: Record<string, unknown> } | { ok: false; erros: string[] };

const texto = (form: FormData, campo: string) => String(form.get(campo) ?? '').trim();
const ouNulo = (v: string) => (v === '' ? null : v);

function numero(form: FormData, campo: string): number | null {
  const v = texto(form, campo).replace(',', '.');
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function mesAno(valor: string, mensagem: string, erros: string[]): string | null {
  if (valor === '') return null;
  if (!mesAnoParaData(valor)) erros.push(mensagem);
  return valor;
}

/**
 * Nova pessoa (`criar`) ou correção (`corrigir`). Na correção, celulares em branco = manter os
 * atuais (a tela não mostra o número inteiro).
 */
export function lerPessoa(form: FormData, modo: 'criar' | 'corrigir'): Leitura {
  const erros: string[] = [];
  const nome = texto(form, 'nome');
  if (!nome) erros.push('Informe o nome.');
  const papel = texto(form, 'papel') || 'condutor';
  const filialId = texto(form, 'filial_id');
  if (!filialId) erros.push('Escolha a filial.');
  const setorIds = form.getAll('setor_ids').map(String).filter(Boolean);
  const setorId = ouNulo(texto(form, 'setor_id'));
  // na correção, nenhum marcado = mantém os setores atuais
  if (papel === 'gestor_filial' && modo === 'criar' && !setorIds.length) {
    erros.push('Marque pelo menos um setor para o gestor.');
  }
  const celularesTexto = texto(form, 'celulares');
  const celulares = lerCelulares(celularesTexto);
  if (!celulares.ok) erros.push(celulares.mensagem);
  else if (modo === 'criar' && !celulares.telefones.length) {
    erros.push('Informe pelo menos um celular.');
  }
  const cnhValidade = mesAno(
    texto(form, 'cnh_validade'),
    'Validade da CNH no formato mm/aaaa.',
    erros,
  );
  const cota = numero(form, 'cota_litros_mes');
  if (Number.isNaN(cota) || (cota !== null && (cota <= 0 || cota > 2000))) {
    erros.push('Cota de combustível entre 1 e 2000 litros.');
  }
  if (erros.length) return { ok: false, erros };

  const corpo: Record<string, unknown> = {
    nome,
    cargo: ouNulo(texto(form, 'cargo')),
    papel,
    filial_id: filialId,
    setor_id: setorId,
    setor_ids: papel === 'gestor_filial' ? setorIds : [],
    cnh_validade: cnhValidade,
  };
  if (modo === 'criar' || celularesTexto !== '') corpo.celulares = celularesTexto;
  if (modo === 'criar') {
    corpo.veiculo_id = papel === 'condutor' ? ouNulo(texto(form, 'veiculo_id')) : null;
    corpo.cota_litros_mes = cota;
  }
  return { ok: true, corpo };
}

/** Novo veículo (`criar`) ou correção (`corrigir`). Frota locada exige a locadora. */
export function lerVeiculo(form: FormData, modo: 'criar' | 'corrigir'): Leitura {
  const erros: string[] = [];
  const placa = lerPlaca(texto(form, 'placa'));
  if (!placa.ok) erros.push(placa.mensagem);
  const marca = texto(form, 'marca');
  if (!marca) erros.push('Informe a marca.');
  const modelo = texto(form, 'modelo');
  if (!modelo) erros.push('Informe o modelo.');
  const filialId = texto(form, 'filial_id');
  if (!filialId) erros.push('Escolha a filial.');
  const tanque = numero(form, 'capacidade_tanque_l');
  if (tanque === null || Number.isNaN(tanque) || tanque <= 0 || tanque > 500) {
    erros.push('Informe a capacidade do tanque.');
  }
  const km = numero(form, 'km_atual') ?? 0;
  if (Number.isNaN(km) || km < 0 || !Number.isInteger(km)) erros.push('Hodômetro em km inteiros.');
  const frota = texto(form, 'frota') || 'propria';
  const locadora = texto(form, 'locadora');
  if (frota === 'locada' && !locadora) erros.push('Escolha a locadora.');
  const crlvDisponivel = form.get('crlv_disponivel') === 'on';
  const crlvTexto = texto(form, 'crlv_validade');
  const crlvValidade = mesAno(crlvTexto, 'Validade do CRLV no formato mm/aaaa.', erros);
  if (crlvDisponivel && crlvTexto === '') erros.push(`Validade do CRLV: ${ERRO_MES_ANO}`);
  const cota = numero(form, 'cota_litros_mes');
  if (Number.isNaN(cota) || (cota !== null && (cota <= 0 || cota > 5000))) {
    erros.push('Cota de combustível entre 1 e 5000 litros.');
  }
  if (erros.length || !placa.ok) return { ok: false, erros };

  const corpo: Record<string, unknown> = {
    placa: placa.placa,
    marca,
    modelo,
    tipo: ouNulo(texto(form, 'tipo')),
    combustivel: texto(form, 'combustivel') || 'flex',
    capacidade_tanque_l: tanque,
    filial_id: filialId,
    setor_id: ouNulo(texto(form, 'setor_id')),
    contrato: frota === 'locada' ? locadora : 'proprio',
    km_atual: km,
    crlv_disponivel: crlvDisponivel,
    crlv_validade: crlvValidade,
  };
  if (modo === 'criar') {
    corpo.condutor_id = ouNulo(texto(form, 'condutor_id'));
    corpo.cota_litros_mes = cota;
  }
  return { ok: true, corpo };
}
