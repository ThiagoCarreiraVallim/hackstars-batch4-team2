'use client';

// Seção "Departamentos" (protótipo deptCard/renDept/togDept/addDept): renomear inline,
// descontinuar/reativar (com confirmação quando em uso) e adicionar.
import {
  Badge,
  Button,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@frota/ui';
import { useState, useTransition, type KeyboardEvent } from 'react';
import {
  alterarSituacaoDepartamentoAcao,
  criarDepartamentoAcao,
  renomearDepartamentoAcao,
  type ResultadoAcao,
} from '@/lib/departamentos/acoes';
import type { Departamento } from '@/lib/departamentos/api';
import { DialogDescontinuar, type AlvoDescontinuar } from './dialog-descontinuar';

/** Descontinuar departamento com pessoas ou veículos pede confirmação antes. */
export const emUso = (d: Pick<Departamento, 'pessoas' | 'veiculos'>) => d.pessoas + d.veiculos > 0;

function avisar(r: ResultadoAcao, sucesso: string) {
  if (r.ok) toast.success(sucesso);
  else toast.error(r.erro);
}

function NomeInline({ depto }: { depto: Departamento }) {
  const [pendente, iniciar] = useTransition();
  function salvar(campo: HTMLInputElement) {
    const nome = campo.value.trim();
    if (nome === depto.nome) return;
    iniciar(async () => {
      const r = await renomearDepartamentoAcao(depto.id, nome);
      if (!r.ok) campo.value = depto.nome;
      avisar(r, 'Departamento renomeado.');
    });
  }
  return (
    <Input
      aria-label={`Nome do departamento ${depto.nome}`}
      defaultValue={depto.nome}
      maxLength={60}
      disabled={pendente}
      onBlur={(e) => salvar(e.currentTarget)}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      className="h-11 max-w-sm"
    />
  );
}

export function TabelaDepartamentos({ departamentos }: { departamentos: Departamento[] }) {
  const [confirmando, setConfirmando] = useState<AlvoDescontinuar | null>(null);
  const [novo, setNovo] = useState('');
  const [pendente, iniciar] = useTransition();

  function alterar(d: Departamento, ativo: boolean, confirmar = false) {
    iniciar(async () => {
      const r = await alterarSituacaoDepartamentoAcao(d.id, ativo, confirmar);
      if (!r.ok && r.emUso) {
        setConfirmando({ id: d.id, nome: d.nome, ...r.emUso });
        return;
      }
      setConfirmando(null);
      avisar(r, ativo ? 'Departamento reativado.' : 'Departamento descontinuado.');
    });
  }

  function descontinuar(d: Departamento) {
    if (emUso(d))
      setConfirmando({ id: d.id, nome: d.nome, pessoas: d.pessoas, veiculos: d.veiculos });
    else alterar(d, false);
  }

  function adicionar() {
    iniciar(async () => {
      const r = await criarDepartamentoAcao(novo);
      avisar(r, 'Departamento criado.');
      if (r.ok) setNovo('');
    });
  }

  const alvo = confirmando && departamentos.find((d) => d.id === confirmando.id);

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            <TableHead className="text-right">Pessoas</TableHead>
            <TableHead className="text-right">Veículos</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="text-right">Ação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {departamentos.map((d) => (
            <TableRow key={d.id}>
              <TableCell>
                <NomeInline key={d.nome} depto={d} />
              </TableCell>
              <TableCell className="text-right tabular-nums">{d.pessoas}</TableCell>
              <TableCell className="text-right tabular-nums">{d.veiculos}</TableCell>
              <TableCell>
                {d.ativo ? (
                  <Badge variant="ok">Ativo</Badge>
                ) : (
                  <Badge variant="neutro">Descontinuado</Badge>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  disabled={pendente}
                  onClick={() => (d.ativo ? descontinuar(d) : alterar(d, true))}
                >
                  {d.ativo ? 'Descontinuar' : 'Reativar'}
                </Button>
              </TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell colSpan={4}>
              <Input
                aria-label="Novo departamento"
                placeholder="Novo departamento"
                value={novo}
                maxLength={60}
                onChange={(e) => setNovo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && novo.trim()) adicionar();
                }}
                className="h-11 max-w-sm"
              />
            </TableCell>
            <TableCell className="text-right">
              <Button disabled={pendente || !novo.trim()} onClick={adicionar}>
                Adicionar
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <DialogDescontinuar
        alvo={confirmando}
        pendente={pendente}
        onFechar={() => setConfirmando(null)}
        onConfirmar={() => alvo && alterar(alvo, false, true)}
      />
    </>
  );
}
