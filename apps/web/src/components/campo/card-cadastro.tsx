// "Cadastro único" (opCad): tudo mascarado, sempre (LGPD). Para corrigir, fala com a gestão.
import {
  AvisoSimulado,
  Badge,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@frota/ui';
import type { ReactNode } from 'react';
import type { Cadastro } from '@/lib/campo/cadastro';
import { DialogCrlv } from './dialog-crlv';

export const RODAPE_CADASTRO =
  'O número de telefone liga você ao cadastro. Dado pessoal protegido (LGPD). Para corrigir algum dado, fale com a gestão de frota.';

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-2">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold text-ink">
        {children}
      </dd>
    </div>
  );
}

export function CardCadastro({ cadastro: c }: { cadastro: Cadastro }) {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm text-muted-foreground">Cadastro único</CardTitle>
        <p className="text-xl font-bold text-ink">{c.nome}</p>
        {c.simulado && <AvisoSimulado texto="cadastro simulado" />}
      </CardHeader>
      <CardContent className="px-4">
        <dl className="flex flex-col divide-y divide-border">
          <Linha rotulo="Departamento e filial">
            {[c.departamento, c.filial && `Filial ${c.filial}`].filter(Boolean).join(' · ') ||
              'não informado'}
          </Linha>
          <Linha rotulo="Telefones">
            {c.telefones === null ? (
              <span className="font-normal text-muted-foreground">
                Não foi possível carregar os telefones.
              </span>
            ) : c.telefones.length === 0 ? (
              <span className="font-normal text-muted-foreground">Nenhum telefone cadastrado</span>
            ) : (
              <ul className="flex flex-col gap-1">
                {c.telefones.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 tabular-nums">
                    {t.mascarado}
                    {t.principal && <Badge variant="info">principal</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Linha>
          <Linha rotulo="CPF">
            <span className="tabular-nums">{c.cpf}</span>
          </Linha>
          <Linha rotulo="CNH">
            <span className="tabular-nums">{c.cnh}</span>
            {c.cnhValidade && (
              <span className="font-normal text-muted-foreground">válida até {c.cnhValidade}</span>
            )}
            <Badge variant={c.seloCnh.tom}>{c.seloCnh.rotulo}</Badge>
          </Linha>
          <Linha rotulo={c.veiculos.length > 1 ? 'Veículos' : 'Veículo'}>
            {c.veiculos.length === 0 ? (
              <span className="font-normal text-muted-foreground">nenhum</span>
            ) : (
              <ul className="flex flex-col gap-1">
                {c.veiculos.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            )}
          </Linha>
          <Linha rotulo="CRLV">
            {c.crlv?.liberado ? (
              <DialogCrlv dados={c.crlv.dados} rotulo="Ver CRLV" />
            ) : (
              <Badge variant="neutro">Não disponível</Badge>
            )}
          </Linha>
        </dl>
      </CardContent>
      <CardFooter className="px-4 text-xs text-muted-foreground">{RODAPE_CADASTRO}</CardFooter>
    </Card>
  );
}
