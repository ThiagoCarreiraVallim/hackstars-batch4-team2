// Aba "Novo cadastro": base importada do Prime, nova pessoa, novo veículo e o registro de
// acessos e mudanças (este, só para a gestão de frota).
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  KpiCard,
} from '@frota/ui';
import { podeCorrigir } from '@/lib/cadastro/abas';
import { cadastrarPessoa, cadastrarVeiculo } from '@/lib/cadastro/acoes';
import type { CadastroApi, EventoRegistro, ResumoBase } from '@/lib/cadastro/api';
import { formatarData, formatarDataHora, formatarNumero } from '@/lib/formatar';
import type { Sessao } from '@/lib/sessao';
import { FormPessoa } from '../form-pessoa';
import { FormVeiculo } from '../form-veiculo';

export function KpisBase({ resumo }: { resumo: ResumoBase }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Base de condutores importada</CardTitle>
        <CardDescription>
          Base do Prime, pseudonimizada
          {resumo.atualizadoEm
            ? ` · atualizada em ${formatarData(new Date(resumo.atualizadoEm))}`
            : ''}
          . CPF e número da CNH não aparecem aqui.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          rotulo="Condutores"
          valor={formatarNumero(resumo.condutoresTotal)}
          rodape={`${formatarNumero(resumo.ativos)} ativos · ${formatarNumero(resumo.inativos)} inativos`}
        />
        <KpiCard
          rotulo="Ativos sem celular"
          valor={formatarNumero(resumo.ativosSemCelular)}
          tom={resumo.ativosSemCelular ? 'atencao' : undefined}
          rodape={`${resumo.ativosSemCelularPct}% não conseguem entrar nem usar o WhatsApp`}
        />
        <KpiCard
          rotulo="Ativos com CNH vencida"
          valor={formatarNumero(resumo.ativosCnhVencida)}
          tom={resumo.ativosCnhVencida ? 'critico' : undefined}
          rodape="não deveriam dirigir"
        />
        <KpiCard
          rotulo="Unidades"
          valor={formatarNumero(resumo.unidades)}
          rodape="com condutores no arquivo"
        />
      </CardContent>
    </Card>
  );
}

export function ListaRegistro({ eventos }: { eventos: EventoRegistro[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Registro de acessos e mudanças</CardTitle>
      </CardHeader>
      <CardContent>
        {eventos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada registrado ainda.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {eventos.map((e) => (
              <li
                key={`${e.ocorridoEm}-${e.texto}`}
                className="flex flex-wrap gap-x-3 py-2 text-sm"
              >
                <span className="text-muted-foreground tabular-nums">
                  {formatarDataHora(new Date(e.ocorridoEm))}
                </span>
                <span>{e.texto}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export async function AbaNovo({ sessao, api }: { sessao: Sessao; api: CadastroApi }) {
  const frota = podeCorrigir(sessao);
  let dados;
  try {
    const [resumo, filiais, setores, setoresGestor, veiculos, condutores, registro] =
      await Promise.all([
        api.resumo(),
        api.filiais(),
        api.setores().catch(() => []),
        frota ? api.setoresGestor().catch(() => []) : Promise.resolve([]),
        api.veiculosOpcoes().catch(() => []),
        api.condutoresOpcoes().catch(() => []),
        frota ? api.registro(8).catch(() => []) : Promise.resolve([]),
      ]);
    dados = { resumo, filiais, setores, setoresGestor, veiculos, condutores, registro };
  } catch {
    return (
      <EstadoVazio
        titulo="Falha ao carregar"
        descricao="Não foi possível carregar. Tente de novo."
      />
    );
  }
  const { resumo, filiais, setores, setoresGestor, veiculos, condutores, registro } = dados;
  return (
    <div className="flex flex-col gap-6">
      <p role="note" className="rounded-lg bg-info-suave p-3 text-sm text-info">
        {frota
          ? 'A gestão de frota cadastra pessoas e veículos. Cada pessoa recebe uma senha temporária e cria a própria senha no primeiro acesso.'
          : 'Você cadastra condutores e veículos da sua filial. Cada pessoa recebe uma senha temporária e cria a própria senha no primeiro acesso.'}
      </p>
      <KpisBase resumo={resumo} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Nova pessoa</CardTitle>
          </CardHeader>
          <CardContent>
            <FormPessoa
              modo="criar"
              acao={cadastrarPessoa}
              filiais={filiais}
              setores={setores}
              setoresGestor={setoresGestor}
              veiculos={veiculos}
              soOperacao={!frota}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Novo veículo</CardTitle>
          </CardHeader>
          <CardContent>
            <FormVeiculo
              modo="criar"
              acao={cadastrarVeiculo}
              filiais={filiais}
              setores={setores}
              condutores={condutores}
            />
          </CardContent>
        </Card>
      </div>
      {frota && <ListaRegistro eventos={registro} />}
    </div>
  );
}
