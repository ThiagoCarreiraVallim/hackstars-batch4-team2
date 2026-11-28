// Mock da API Prime (abastecimento), sem dependências. Mesmo contrato de
// packages/integrations/src/prime/prime.schema.ts. Dados gerados de forma determinística por placa.
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 4010);
const TOKEN = process.env.PRIME_API_TOKEN ?? 'dev-token';
const PLACAS_DEMO = (process.env.PRIME_MOCK_PLACAS ?? 'ABC1D23,QWE4R56,BRA2E19').split(',');
const DIA_MS = 24 * 60 * 60 * 1000;

/** @type {Map<string, { placa: string, bloqueado: boolean, motivo: string | null, atualizadoEm: string }>} */
const bloqueios = new Map();

function prng(seedText) {
  let seed = [...seedText].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function abastecimentos(placa, desde, ate) {
  const rand = prng(placa);
  let km = 20_000 + Math.floor(rand() * 80_000);
  const itens = [];
  const inicio = Date.UTC(2026, 0, 1);
  for (let t = inicio, i = 0; t <= ate.getTime(); t += Math.floor(2 + rand() * 3) * DIA_MS, i++) {
    const litros = Math.round((35 + rand() * 40) * 10) / 10;
    km += Math.floor(300 + rand() * 450);
    if (t < desde.getTime()) continue;
    itens.push({
      id: `${placa}-${i}`,
      placa,
      dataHora: new Date(t + 11 * 60 * 60 * 1000).toISOString(),
      litros,
      valorTotal: Math.round(litros * 6.29 * 100) / 100,
      hodometroKm: km,
      posto: ['Posto Trevo Sinop', 'Posto BR-163 Sorriso', 'Auto Posto Lucas'][i % 3],
      combustivel: 'diesel_s10',
    });
  }
  return itens;
}

function statusDe(placa) {
  return (
    bloqueios.get(placa) ?? {
      placa,
      bloqueado: false,
      motivo: null,
      atualizadoEm: new Date().toISOString(),
    }
  );
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  if (url.pathname === '/health') return send(res, 200, { status: 'ok' });
  if (req.headers.authorization !== `Bearer ${TOKEN}`)
    return send(res, 401, { erro: 'token inválido' });

  try {
    if (req.method === 'GET' && url.pathname === '/v1/abastecimentos') {
      const desde = new Date(url.searchParams.get('desde') ?? Date.now() - 30 * DIA_MS);
      const ate = new Date(url.searchParams.get('ate') ?? Date.now());
      const placa = url.searchParams.get('placa');
      const dados = (placa ? [placa] : PLACAS_DEMO).flatMap((p) => abastecimentos(p, desde, ate));
      return send(res, 200, { dados });
    }

    const bloqueio = /^\/v1\/veiculos\/([^/]+)\/bloqueio$/.exec(url.pathname);
    if (bloqueio) {
      const placa = decodeURIComponent(bloqueio[1]);
      if (req.method === 'GET') return send(res, 200, statusDe(placa));
      if (req.method === 'PUT') {
        const { motivo } = await readJson(req);
        const status = {
          placa,
          bloqueado: true,
          motivo: motivo ?? null,
          atualizadoEm: new Date().toISOString(),
        };
        bloqueios.set(placa, status);
        console.info(`[prime-mock] BLOQUEIO ${placa}: ${status.motivo}`);
        return send(res, 200, status);
      }
      if (req.method === 'DELETE') {
        const status = {
          placa,
          bloqueado: false,
          motivo: null,
          atualizadoEm: new Date().toISOString(),
        };
        bloqueios.set(placa, status);
        console.info(`[prime-mock] LIBERADO ${placa}`);
        return send(res, 200, status);
      }
    }
    return send(res, 404, { erro: 'rota não encontrada' });
  } catch (error) {
    return send(res, 400, { erro: String(error) });
  }
});

server.listen(PORT, () => console.info(`[prime-mock] ouvindo em :${PORT}`));
