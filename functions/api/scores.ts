interface Env {
  LEADERBOARD: KVNamespace;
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
};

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

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const entries = await readEntries(env);
  return new Response(JSON.stringify({ entries }), { headers: JSON_HEADERS });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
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
      headers: JSON_HEADERS,
    });
  }

  const entry: LeaderboardEntry = {
    id: `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    name,
    score,
    catId,
    date: Date.now(),
  };

  const existing = await readEntries(env);
  const entries = [...existing, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ENTRIES);

  await env.LEADERBOARD.put(KV_KEY, JSON.stringify(entries));
  return new Response(JSON.stringify({ entry, entries }), {
    status: 201,
    headers: JSON_HEADERS,
  });
};
