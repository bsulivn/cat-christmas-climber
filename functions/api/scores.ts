interface KVStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface Env {
  LEADERBOARD: KVStore;
}

interface PagesContext<E = unknown> {
  request: Request;
  env: E;
}

interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  catId: 'ollie' | 'ginger' | 'tuxedo' | 'calico';
  date: number;
}

const VALID_CATS = new Set(['ollie', 'ginger', 'tuxedo', 'calico']);
const KV_KEY = 'scores_v1';
const MAX_ENTRIES = 25;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// Only the static game hosts need cross-origin access. Pages itself is same-origin.
function responseHeaders(request: Request) {
  const headers = new Headers(JSON_HEADERS);
  const origin = request.headers.get('Origin') ?? '';
  if (origin === 'https://bsulivn.github.io' || /^https:\/\/[a-z0-9.-]+\.ts\.net:8452$/.test(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
  }
  return headers;
}

async function readEntries(env: Env): Promise<LeaderboardEntry[]> {
  const raw = await env.LEADERBOARD.get(KV_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const onRequestOptions = ({ request }: PagesContext): Response =>
  new Response(null, { status: 204, headers: responseHeaders(request) });

export const onRequestGet = async ({ request, env }: PagesContext<Env>): Promise<Response> => {
  const entries = await readEntries(env);
  return new Response(JSON.stringify({ entries }), { headers: responseHeaders(request) });
};

export const onRequestPost = async ({ request, env }: PagesContext<Env>): Promise<Response> => {
  const headers = responseHeaders(request);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
    return new Response(null, { status: 415, headers });
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers,
    });
  }

  if (!body || typeof body !== 'object') {
    return new Response(null, { status: 400, headers });
  }
  const rawName = typeof body.name === 'string' ? body.name : '';
  const name = rawName.trim().slice(0, 16) || 'Festive Cat';
  const score =
    typeof body.score === 'number' && Number.isFinite(body.score)
      ? Math.max(0, Math.min(1_000_000, Math.floor(body.score)))
      : 0;
  const catId =
    typeof body.catId === 'string' && VALID_CATS.has(body.catId)
      ? (body.catId as LeaderboardEntry['catId'])
      : 'ollie';

  if (score <= 0) {
    return new Response(JSON.stringify({ error: 'Score must be > 0' }), {
      status: 400,
      headers,
    });
  }

  const entry: LeaderboardEntry = {
    id: typeof body.id === 'string' && /^[a-f0-9-]{36}$/i.test(body.id)
      ? body.id : crypto.randomUUID(),
    name,
    score,
    catId,
    date: Date.now(),
  };

  const existing = await readEntries(env);
  // A client may retry after the server saved a run, or update the display name for that run.
  const saved = existing.find(({ id }) => id === entry.id);
  if (saved) {
    if (saved.name !== entry.name) {
      saved.name = entry.name;
      await env.LEADERBOARD.put(KV_KEY, JSON.stringify(existing));
    }
    return Response.json({ entry: saved, entries: existing }, { headers });
  }
  const entries = [...existing, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ENTRIES);

  await env.LEADERBOARD.put(KV_KEY, JSON.stringify(entries));
  return new Response(JSON.stringify({ entry, entries }), {
    status: 201,
    headers,
  });
};
