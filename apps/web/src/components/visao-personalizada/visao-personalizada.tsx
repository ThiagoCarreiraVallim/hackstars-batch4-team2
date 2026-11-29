'use client';

// Tela da visão personalizada. A configuração vive na URL (`?v=`): cada mudança vai para o
// histórico (o voltar funciona) e o servidor pede à C3 o que faltar. Enquanto a resposta não
// chega, a tela recalcula na hora com os dados que já tem, se eles bastarem.
import { AvisoSimulado, EstadoVazio, toast } from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { ErroIndicadores } from '@/components/painel/estados';
import type { Atalho } from '@/lib/painel/periodo';
import {
  apagarVisaoAcao,
  salvarVisaoAcao,
  valoresDimensaoAcao,
} from '@/lib/visao-personalizada/acoes';
import {
  dimensoesSelecionaveis,
  fonteDoIndicador,
  normalizarConfig,
  type ConfigVisao,
  type DimensaoVisao,
} from '@/lib/visao-personalizada/config';
import { dadosServem, valoresServem, type ResultadoFonte } from '@/lib/visao-personalizada/fonte';
import { montarPivo, valoresDaDimensao } from '@/lib/visao-personalizada/pivo';
import { codificarVisao, hrefVisao } from '@/lib/visao-personalizada/url';
import type { VisaoSalva } from '@/lib/visao-personalizada/visoes-salvas';
import { EsqueletoResultado } from './esqueleto-visao';
import { FiltrosVisao, type EstadoValores } from './filtros-visao';
import { MontarVisao } from './montar-visao';
import { PeriodoVisao } from './periodo-visao';
import { ResultadoVisao } from './resultado-visao';

export interface VisaoPersonalizadaProps {
  config: ConfigVisao;
  resultado: ResultadoFonte;
  visoes: VisaoSalva[] | null;
  atalhos: Atalho[];
  meses: string[];
}

/** Chave do cache de valores de um filtro (o que muda a lista: fonte, período, outros filtros). */
function chaveValores(config: ConfigVisao, dim: DimensaoVisao): string {
  const { [dim]: _, ...outros } = config.filtros;
  return JSON.stringify([fonteDoIndicador(config.indicador), config.periodo, outros, dim]);
}

export function VisaoPersonalizada({
  config: daUrl,
  resultado,
  visoes: visoesIniciais,
  atalhos,
  meses,
}: VisaoPersonalizadaProps) {
  const router = useRouter();
  const [navegando, navegar] = useTransition();
  const [salvando, salvar] = useTransition();

  // Volta para a configuração da URL quando ela muda (voltar do navegador, link).
  const chaveUrl = codificarVisao(daUrl);
  const [ultimaUrl, setUltimaUrl] = useState(chaveUrl);
  const [config, setConfig] = useState(daUrl);
  if (ultimaUrl !== chaveUrl) {
    setUltimaUrl(chaveUrl);
    setConfig(daUrl);
  }
  const [visoes, setVisoes] = useState(visoesIniciais);
  const [extras, setExtras] = useState<Record<string, EstadoValores>>({});

  const dados = resultado.ok ? resultado.dados : null;
  const servem = !!dados && dadosServem(dados, config);
  const pivo = useMemo(
    () => (dados && servem ? montarPivo(dados, config) : null),
    [dados, servem, config],
  );

  function mudar(nova: ConfigVisao) {
    const n = normalizarConfig(nova);
    setConfig(n);
    navegar(() => router.push(hrefVisao(n), { scroll: false }));
  }

  function valores(dim: DimensaoVisao): EstadoValores {
    if (dados && valoresServem(dados, config, dim)) return valoresDaDimensao(dados, config, dim);
    return extras[chaveValores(config, dim)];
  }

  async function abrir(dim: DimensaoVisao) {
    if (dados && valoresServem(dados, config, dim)) return;
    const chave = chaveValores(config, dim);
    if (extras[chave] && extras[chave] !== 'erro') return;
    setExtras((e) => ({ ...e, [chave]: 'carregando' }));
    const r = await valoresDimensaoAcao(config, dim).catch(() => ({ ok: false as const }));
    setExtras((e) => ({ ...e, [chave]: r.ok ? r.valores : 'erro' }));
  }

  function salvarVisao(nome: string): Promise<boolean> {
    return new Promise((fim) =>
      salvar(async () => {
        const r = await salvarVisaoAcao(nome, config);
        if (r.ok) {
          setVisoes(r.visoes);
          toast.success(r.mensagem);
        } else toast.error(r.mensagem);
        fim(r.ok);
      }),
    );
  }

  function apagarVisao(v: VisaoSalva) {
    salvar(async () => {
      const r = await apagarVisaoAcao(v.id);
      if (r.ok) {
        setVisoes(r.visoes);
        toast.success(`Visão apagada: ${v.nome}`);
      } else toast.error(r.mensagem);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PeriodoVisao
        periodo={config.periodo}
        atalhos={atalhos}
        meses={meses}
        onChange={(periodo) => mudar({ ...config, periodo })}
      />
      {dados?.fixture && (
        <AvisoSimulado
          variante="faixa"
          texto="Dados simulados: a API de indicadores não respondeu, a tela mostra uma amostra sintética."
        />
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <MontarVisao
          config={config}
          onChange={mudar}
          visoes={visoes}
          salvando={salvando}
          onSalvar={salvarVisao}
          onCarregar={(v) => mudar(v.config)}
          onApagar={apagarVisao}
        />
        <FiltrosVisao
          config={config}
          dimensoes={dimensoesSelecionaveis(config.indicador)}
          valores={valores}
          onAbrir={abrir}
          onChange={(filtros) => mudar({ ...config, filtros })}
        />
      </div>
      {pivo && dados ? (
        <ResultadoVisao pivo={pivo} config={config} dados={dados} />
      ) : navegando || resultado.ok ? (
        <EsqueletoResultado />
      ) : resultado.motivo === 'indisponivel' ? (
        <EstadoVazio titulo="Os indicadores ainda não estão disponíveis na API." />
      ) : (
        <ErroIndicadores />
      )}
    </div>
  );
}
