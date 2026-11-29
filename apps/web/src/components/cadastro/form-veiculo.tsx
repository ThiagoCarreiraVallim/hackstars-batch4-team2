'use client';

// Formulário de veículo do /cadastro: "Novo veículo" (aba Novo cadastro) e o modal "Corrigir"
// (aba Veículos). Placa ABC-1D23 ou ABC-1234; frota locada pede a locadora; CRLV liberado pede
// a validade.
import { Button, SelectField, TextField } from '@frota/ui';
import { useState } from 'react';
import type { EstadoCadastro } from '@/lib/cadastro/acoes';
import type { Opcao, OpcaoCondutor, OpcaoSetor, VeiculoCadastro } from '@/lib/cadastro/api';
import { ListaErros } from './lista-erros';
import { useEnvio } from './use-envio';

export const LOCADORAS = [
  { valor: 'localiza', rotulo: 'Localiza' },
  { valor: 'transamerica', rotulo: 'Transamérica' },
  { valor: 'locacao_americas', rotulo: 'Locação Américas' },
];
const COMBUSTIVEIS = [
  { valor: 'flex', rotulo: 'Flex' },
  { valor: 'gasolina', rotulo: 'Gasolina' },
  { valor: 'etanol', rotulo: 'Etanol' },
  { valor: 'diesel', rotulo: 'Diesel' },
];
const TIPOS = [
  { valor: '', rotulo: 'Não informado' },
  { valor: 'carro', rotulo: 'Carro' },
  { valor: 'caminhonete', rotulo: 'Caminhonete' },
  { valor: 'caminhao', rotulo: 'Caminhão' },
  { valor: 'moto', rotulo: 'Moto' },
];

export interface FormVeiculoProps {
  modo: 'criar' | 'corrigir';
  acao: (anterior: EstadoCadastro, form: FormData) => Promise<EstadoCadastro>;
  filiais: Opcao[];
  setores: OpcaoSetor[];
  condutores?: OpcaoCondutor[];
  inicial?: VeiculoCadastro;
  onSalvo?: (estado: EstadoCadastro) => void;
}

export function FormVeiculo({
  modo,
  acao,
  filiais,
  setores,
  condutores = [],
  inicial,
  onSalvo,
}: FormVeiculoProps) {
  const [filialId, setFilialId] = useState(inicial?.filialId ?? filiais[0]?.id ?? '');
  const [frota, setFrota] = useState<string>(inicial?.frota ?? 'propria');
  const [crlv, setCrlv] = useState(inicial?.crlvDisponivel ?? false);
  const { ref, estado, pendente, onSubmit } = useEnvio(acao, {
    limpar: modo === 'criar',
    onOk: onSalvo,
  });

  const criando = modo === 'criar';
  const id = (campo: string) => `${modo}-veiculo-${inicial?.id ?? 'novo'}-${campo}`;
  const daFilial = setores.filter((s) => !s.filialId || s.filialId === filialId);

  return (
    <form ref={ref} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <ListaErros erros={estado.ok === false ? estado.erros : undefined} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={id('placa')}
          name="placa"
          rotulo="Placa"
          placeholder="ABC-1D23"
          className="uppercase"
          defaultValue={inicial?.placa}
          required
        />
        <TextField id={id('marca')} name="marca" rotulo="Marca" defaultValue={inicial?.marca} />
        <TextField id={id('modelo')} name="modelo" rotulo="Modelo" defaultValue={inicial?.modelo} />
        <SelectField
          id={id('tipo')}
          name="tipo"
          rotulo="Tipo"
          defaultValue={inicial?.tipo ?? ''}
          opcoes={TIPOS}
        />
        <SelectField
          id={id('combustivel')}
          name="combustivel"
          rotulo="Combustível"
          defaultValue={inicial?.combustivel ?? 'flex'}
          opcoes={COMBUSTIVEIS}
        />
        <TextField
          id={id('tanque')}
          name="capacidade_tanque_l"
          rotulo="Tanque (L)"
          inputMode="decimal"
          defaultValue={inicial?.capacidadeTanqueL ?? ''}
        />
        <SelectField
          id={id('filial')}
          name="filial_id"
          rotulo="Filial"
          value={filialId}
          onChange={(e) => setFilialId(e.target.value)}
          opcoes={filiais.map((f) => ({ valor: f.id, rotulo: f.nome }))}
        />
        <SelectField
          id={id('setor')}
          name="setor_id"
          rotulo="Setor"
          defaultValue={inicial?.setorId ?? ''}
          opcoes={[
            { valor: '', rotulo: 'Sem setor' },
            ...daFilial.map((s) => ({ valor: s.id, rotulo: s.nome })),
          ]}
        />
        <SelectField
          id={id('frota')}
          name="frota"
          rotulo="Frota"
          value={frota}
          onChange={(e) => setFrota(e.target.value)}
          opcoes={[
            { valor: 'propria', rotulo: 'Próprio' },
            { valor: 'locada', rotulo: 'Locado' },
          ]}
        />
        {frota === 'locada' && (
          <SelectField
            id={id('locadora')}
            name="locadora"
            rotulo="Locadora"
            defaultValue={
              inicial?.contrato && inicial.contrato !== 'proprio' ? inicial.contrato : ''
            }
            opcoes={[{ valor: '', rotulo: 'Escolha' }, ...LOCADORAS]}
          />
        )}
        <TextField
          id={id('km')}
          name="km_atual"
          rotulo="Hodômetro atual (km)"
          inputMode="numeric"
          defaultValue={inicial?.kmAtual ?? ''}
        />
        {criando && (
          <>
            <SelectField
              id={id('condutor')}
              name="condutor_id"
              rotulo="Condutor"
              defaultValue=""
              opcoes={[
                { valor: '', rotulo: 'Sem condutor fixo' },
                ...condutores
                  .filter((c) => c.filialId === filialId)
                  .map((c) => ({ valor: c.id, rotulo: c.nome })),
              ]}
            />
            <TextField
              id={id('cota')}
              name="cota_litros_mes"
              rotulo="Cota de combustível do veículo (L/mês)"
              inputMode="decimal"
            />
          </>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="crlv_disponivel"
          checked={crlv}
          onChange={(e) => setCrlv(e.target.checked)}
          className="size-5 accent-primary"
        />
        <span className="text-sm">Disponibilizar o CRLV para o condutor</span>
      </label>
      {(crlv || inicial?.crlvValidade) && (
        <div className="sm:w-1/2">
          <TextField
            id={id('crlv')}
            name="crlv_validade"
            rotulo="Validade do CRLV (mm/aaaa)"
            placeholder="10/2027"
            inputMode="numeric"
            defaultValue={inicial?.crlvValidade ?? ''}
          />
        </div>
      )}
      <div>
        <Button type="submit" disabled={pendente}>
          {criando ? 'Cadastrar veículo' : 'Salvar correção'}
        </Button>
      </div>
    </form>
  );
}
