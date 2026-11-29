'use client';

// "Pedir um veículo emprestado" (protótipo v14): cascata filial → setor → veículo com a
// contagem em cada select; trocar a filial limpa setor e veículo. Valida na tela com as mesmas
// mensagens da API e mostra os erros em lista.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@frota/ui';
import { useState, useTransition, type FormEvent } from 'react';
import { ListaErros } from '@/components/cadastro/lista-erros';
import { pedirEmprestimoAcao } from '@/lib/emprestimos/acoes';
import type { PessoaEquipe, VeiculoDisponivel } from '@/lib/emprestimos/api';
import {
  LIMITES_DIAS,
  errosDoPedido,
  opcoesFilial,
  opcoesSetor,
  rotuloVeiculo,
  veiculosDaCascata,
} from '@/lib/emprestimos/tela';

export interface FormPedidoProps {
  veiculos: VeiculoDisponivel[];
  /** Departamentos do gestor (destino). Um só = campo travado. */
  setores: { id: string; nome: string }[];
  /** Equipe por departamento de destino. */
  equipes: Record<string, PessoaEquipe[]>;
}

function Campo({
  id,
  rotulo,
  children,
}: {
  id: string;
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
    </div>
  );
}

export function FormPedido({ veiculos, setores, equipes }: FormPedidoProps) {
  const [filial, setFilial] = useState<string | null>(null);
  const [setor, setSetor] = useState<string | null>(null);
  const [veiculo, setVeiculo] = useState<string | null>(null);
  const [para, setPara] = useState<string | null>(setores.length === 1 ? setores[0]!.id : null);
  const [condutor, setCondutor] = useState<string | null>(null);
  const [dias, setDias] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erros, setErros] = useState<string[]>([]);
  const [pendente, iniciar] = useTransition();

  const filiais = opcoesFilial(veiculos);
  const setoresVeiculo = opcoesSetor(veiculos, filial);
  const lista = veiculosDaCascata(veiculos, filial, setor);
  const equipe = para ? (equipes[para] ?? []) : [];

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    const campos = {
      veiculoId: veiculo,
      paraDepartamentoId: para,
      condutorId: condutor,
      dias,
      motivo,
    };
    const locais = errosDoPedido(campos, veiculos, equipe);
    setErros(locais);
    if (locais.length) return;
    iniciar(async () => {
      const r = await pedirEmprestimoAcao({ ...campos, dias: Number(dias) });
      if (!r.ok) {
        setErros(r.erros);
        return;
      }
      toast.success(`Pedido ${r.dado.codigo} enviado ao Gestor de Frota.`);
      setVeiculo(null);
      setCondutor(null);
      setDias('');
      setMotivo('');
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pedir um veículo emprestado</CardTitle>
        <CardDescription>
          O Gestor de Frota autoriza. O checklist de saída é feito pelo setor que empresta e o de
          devolução por quem devolve.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
          <ListaErros erros={erros} />
          <div className="grid gap-4 md:grid-cols-3">
            <Campo id="emp-filial" rotulo="Filial do veículo">
              <Select
                value={filial ?? ''}
                onValueChange={(v) => {
                  setFilial(v);
                  setSetor(null);
                  setVeiculo(null);
                }}
              >
                <SelectTrigger id="emp-filial" className="h-11 w-full">
                  <SelectValue placeholder="Escolha a filial" />
                </SelectTrigger>
                <SelectContent>
                  {filiais.map((f) => (
                    <SelectItem key={f.valor} value={f.valor}>
                      {f.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo id="emp-setor" rotulo="Setor que vai emprestar">
              <Select
                value={setor ?? ''}
                disabled={!filial}
                onValueChange={(v) => {
                  setSetor(v);
                  setVeiculo(null);
                }}
              >
                <SelectTrigger id="emp-setor" className="h-11 w-full">
                  <SelectValue placeholder="Todos os setores" />
                </SelectTrigger>
                <SelectContent>
                  {setoresVeiculo.map((s) => (
                    <SelectItem key={s.valor} value={s.valor}>
                      {s.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo id="emp-veiculo" rotulo="Veículo">
              <Select value={veiculo ?? ''} disabled={!filial} onValueChange={setVeiculo}>
                <SelectTrigger id="emp-veiculo" className="h-11 w-full">
                  <SelectValue
                    placeholder={lista.length ? 'Escolha o veículo' : 'Nenhum veículo livre'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {lista.map((v) => (
                    <SelectItem key={v.id} value={v.id} disabled={v.bloqueado}>
                      {rotuloVeiculo(v)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo id="emp-para" rotulo="Para o departamento">
              {setores.length > 1 ? (
                <Select
                  value={para ?? ''}
                  onValueChange={(v) => {
                    setPara(v);
                    setCondutor(null);
                  }}
                >
                  <SelectTrigger id="emp-para" className="h-11 w-full">
                    <SelectValue placeholder="Escolha o departamento" />
                  </SelectTrigger>
                  <SelectContent>
                    {setores.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="emp-para"
                  className="h-11"
                  value={setores[0]?.nome ?? '—'}
                  disabled
                  readOnly
                />
              )}
            </Campo>
            <Campo id="emp-quem" rotulo="Quem vai usar">
              <Select value={condutor ?? ''} disabled={!para} onValueChange={setCondutor}>
                <SelectTrigger id="emp-quem" className="h-11 w-full">
                  <SelectValue
                    placeholder={equipe.length ? 'Escolha da sua equipe' : 'Sem pessoas na equipe'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {equipe.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo
              id="emp-dias"
              rotulo={`Por quantos dias (${LIMITES_DIAS.min} a ${LIMITES_DIAS.max})`}
            >
              <Input
                id="emp-dias"
                className="h-11 tabular-nums"
                type="number"
                inputMode="numeric"
                min={LIMITES_DIAS.min}
                max={LIMITES_DIAS.max}
                value={dias}
                onChange={(e) => setDias(e.target.value)}
              />
            </Campo>
          </div>
          <Campo id="emp-motivo" rotulo="Motivo">
            <Input
              id="emp-motivo"
              className="h-11"
              maxLength={500}
              placeholder="Ex.: atendimento em campo, veículo do setor em manutenção"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </Campo>
          <div>
            <Button type="submit" disabled={pendente}>
              {pendente ? 'Enviando…' : 'Enviar pedido'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
