'use client';

// Fluxo de importação (F02, issue #51): escolher arquivo e campos da fonte → Validar (prévia)
// → Aplicar com confirmação → resultado. O File fica só em memória; as Server Actions repassam
// o multipart à API com o token, no servidor.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { aplicarImportacao, validarImportacao } from '@/lib/acoes-importacao';
import {
  FONTES_PLANILHA,
  type Empresa,
  type Filial,
  type FontePlanilha,
  type ResultadoEnvio,
  type ValoresPlanilha,
} from '@/lib/importacao-api/api';
import { ROTULO_FONTE, textoConfirmacao, textoResultado } from '@/lib/importacao-api/apresentacao';
import { extensoesAceitas } from '@/lib/importacao-api/formulario';
import { PreviaImportacao } from './previa-importacao';

const TRIGGER = 'h-11 w-full data-[size=default]:h-11';

export interface FluxoImportacaoProps {
  empresas: Empresa[];
  filiais: Filial[];
  /** Para teste e para abrir já numa fonte. */
  inicial?: {
    fonte?: FontePlanilha;
    resultado?: ResultadoEnvio | null;
    erro?: string | null;
    pendente?: boolean;
    confirmando?: boolean;
  };
  anoAtual?: number;
}

export const rotuloFilial = (f: Filial) =>
  f.unidadePrime && f.unidadePrime !== f.nome ? `${f.nome} (${f.unidadePrime})` : f.nome;

export function FluxoImportacao({
  empresas,
  filiais,
  inicial = {},
  anoAtual = new Date().getFullYear(),
}: FluxoImportacaoProps) {
  const router = useRouter();
  const [fonte, setFonte] = useState<FontePlanilha>(inicial.fonte ?? 'planilha_orcamento');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [ano, setAno] = useState(String(anoAtual));
  const [filialId, setFilialId] = useState('');
  const [valores, setValores] = useState<ValoresPlanilha>('previsto');
  const [empresaId, setEmpresaId] = useState('');
  const [resultado, setResultado] = useState<ResultadoEnvio | null>(inicial.resultado ?? null);
  const [erro, setErro] = useState<string | null>(inicial.erro ?? null);
  const [confirmando, setConfirmando] = useState(inicial.confirmando ?? false);
  const [pendenteTransicao, iniciar] = useTransition();
  const pendente = pendenteTransicao || !!inicial.pendente;

  function limpar() {
    setResultado(null);
    setErro(null);
  }

  function montarForm(): FormData {
    const f = new FormData();
    if (arquivo) f.set('arquivo', arquivo, arquivo.name);
    f.set('fonte', fonte);
    if (fonte === 'planilha_orcamento') {
      f.set('ano', ano);
      f.set('filial_id', filialId);
      f.set('valores', valores);
    }
    if (fonte === 'planilha_pessoas') f.set('empresa_id', empresaId);
    return f;
  }

  function validar() {
    limpar();
    iniciar(async () => {
      const r = await validarImportacao(montarForm());
      if (r.ok) setResultado(r.resultado);
      else setErro(r.mensagem);
    });
  }

  function aplicar() {
    iniciar(async () => {
      const r = await aplicarImportacao(montarForm());
      setConfirmando(false);
      if (r.ok) {
        setErro(null);
        setResultado(r.resultado);
        toast.success('Importação gravada', { description: textoResultado(r.resultado) });
        router.refresh();
      } else {
        setErro(r.mensagem);
        toast.error(r.mensagem);
      }
    });
  }

  const validas = resultado?.importacao.linhasValidas ?? 0;
  const empresaAtual = empresas.find((e) => e.id === empresaId);
  const filialAtual = filiais.find((f) => f.id === filialId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Importar arquivo</CardTitle>
        <CardDescription>
          Escolha o arquivo e valide: nada é gravado antes de você conferir a prévia e aplicar.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <form
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            validar();
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="importacao-fonte">Tipo de arquivo</Label>
            <Select
              value={fonte}
              onValueChange={(v) => {
                setFonte(v as FontePlanilha);
                setArquivo(null);
                limpar();
              }}
            >
              <SelectTrigger id="importacao-fonte" className={TRIGGER}>
                <SelectValue>{ROTULO_FONTE[fonte]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {FONTES_PLANILHA.map((f) => (
                  <SelectItem key={f} value={f}>
                    {ROTULO_FONTE[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="importacao-arquivo">
              Arquivo ({extensoesAceitas(fonte).join(' ou ')}, até 5 MB)
            </Label>
            <Input
              key={fonte}
              id="importacao-arquivo"
              type="file"
              accept={extensoesAceitas(fonte).join(',')}
              className="h-11 py-2"
              onChange={(e) => {
                setArquivo(e.target.files?.[0] ?? null);
                limpar();
              }}
            />
          </div>

          {fonte === 'planilha_orcamento' && (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="importacao-ano">Ano</Label>
                <Input
                  id="importacao-ano"
                  type="number"
                  inputMode="numeric"
                  min={2020}
                  max={2100}
                  value={ano}
                  onChange={(e) => setAno(e.target.value)}
                  className="h-11 tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="importacao-filial">Filial (unidade)</Label>
                <Select value={filialId} onValueChange={setFilialId}>
                  <SelectTrigger id="importacao-filial" className={TRIGGER}>
                    <SelectValue placeholder="Escolha a filial">
                      {filialAtual ? rotuloFilial(filialAtual) : undefined}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {filiais.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {rotuloFilial(f)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="importacao-valores">Os valores são</Label>
                <Select value={valores} onValueChange={(v) => setValores(v as ValoresPlanilha)}>
                  <SelectTrigger id="importacao-valores" className={TRIGGER}>
                    <SelectValue>{valores === 'previsto' ? 'Previstos' : 'Realizados'}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="previsto">Previstos</SelectItem>
                    <SelectItem value="realizado">Realizados</SelectItem>
                  </SelectContent>
                </Select>
                <span className="text-xs text-muted-foreground">
                  Vale quando a planilha não tem a linha P R D.
                </span>
              </div>
            </>
          )}

          {fonte === 'planilha_pessoas' && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="importacao-empresa">Empresa</Label>
              <Select value={empresaId} onValueChange={setEmpresaId}>
                <SelectTrigger id="importacao-empresa" className={TRIGGER}>
                  <SelectValue placeholder="Escolha a empresa">{empresaAtual?.nome}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {empresas.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex items-end md:col-span-2 xl:col-span-4">
            <Button type="submit" disabled={!arquivo || pendente}>
              {pendente && !confirmando ? 'Validando…' : 'Validar'}
            </Button>
          </div>
        </form>

        {fonte === 'planilha_pessoas' && (
          <p role="note" className="rounded-lg bg-info-suave p-3 text-sm text-info">
            Nome, celular, CPF e CNH são pseudonimizados no servidor antes da prévia; o CPF real não
            é gravado.
          </p>
        )}

        {pendente && !resultado && (
          <p role="status" className="text-sm text-muted-foreground">
            Lendo o arquivo e validando as linhas…
          </p>
        )}

        {erro && (
          <p
            role="alert"
            className="rounded-lg border border-critico/30 bg-critico-suave p-3 text-sm text-critico"
          >
            {erro}
          </p>
        )}

        {resultado && (
          <PreviaImportacao
            resultado={resultado}
            pendente={pendente}
            onAplicar={() => setConfirmando(true)}
          />
        )}

        <Dialog open={confirmando} onOpenChange={(aberto) => !aberto && setConfirmando(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Aplicar importação</DialogTitle>
              <DialogDescription>{textoConfirmacao(validas)}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmando(false)} disabled={pendente}>
                Cancelar
              </Button>
              <Button onClick={aplicar} disabled={pendente || validas === 0}>
                {pendente ? 'Gravando…' : 'Gravar'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
