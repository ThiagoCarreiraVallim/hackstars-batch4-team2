'use client';

// Botão "Corrigir" das abas Pessoas e Veículos: abre o modal com o formulário preenchido.
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@frota/ui';
import { useCallback, useState } from 'react';
import { corrigirPessoa, corrigirVeiculo } from '@/lib/cadastro/acoes';
import type { Opcao, OpcaoSetor, PessoaCadastro, VeiculoCadastro } from '@/lib/cadastro/api';
import { FormPessoa } from './form-pessoa';
import { FormVeiculo } from './form-veiculo';

interface Comum {
  filiais: Opcao[];
  setores: OpcaoSetor[];
}

function Modal({
  titulo,
  descricao,
  children,
}: {
  titulo: string;
  descricao: string;
  children: (fechar: () => void) => React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const fechar = useCallback(() => setAberto(false), []);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <Button variant="outline" size="sm" className="min-h-11" onClick={() => setAberto(true)}>
        Corrigir
      </Button>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        {aberto && children(fechar)}
      </DialogContent>
    </Dialog>
  );
}

export function CorrigirPessoa({
  pessoa,
  filiais,
  setores,
  setoresGestor = [],
}: Comum & { pessoa: PessoaCadastro; setoresGestor?: Opcao[] }) {
  return (
    <Modal titulo={`Corrigir ${pessoa.nome}`} descricao="A correção fica registrada na auditoria.">
      {(fechar) => (
        <FormPessoa
          modo="corrigir"
          acao={corrigirPessoa.bind(null, pessoa.id)}
          filiais={filiais}
          setores={setores}
          setoresGestor={setoresGestor}
          inicial={pessoa}
          onSalvo={fechar}
        />
      )}
    </Modal>
  );
}

export function CorrigirVeiculo({
  veiculo,
  filiais,
  setores,
}: Comum & { veiculo: VeiculoCadastro }) {
  return (
    <Modal
      titulo={`Corrigir ${veiculo.placa}`}
      descricao="A correção fica registrada na auditoria."
    >
      {(fechar) => (
        <FormVeiculo
          modo="corrigir"
          acao={corrigirVeiculo.bind(null, veiculo.id)}
          filiais={filiais}
          setores={setores}
          inicial={veiculo}
          onSalvo={fechar}
        />
      )}
    </Modal>
  );
}
