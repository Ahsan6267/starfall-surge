/**
 * Starfall Surge — Cloudflare Worker (Static Assets + KV Global Leaderboard)
 */
const LEADERBOARD_KEY = 'top_scores_v1';
const MAX_BODY_BYTES = 2048;

function sanitizeName(raw) {
  const cleaned = String(raw || 'Pilot')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 16);
  return cleaned || 'Pilot';
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return Response.json({ ok: true, service: 'starfall-surge' });
    }

    if (url.pathname === '/api/leaderboard') {
      if (request.method === 'GET') {
        try {
          const entries = (await env.LEADERBOARD_KV.get(LEADERBOARD_KEY, 'json')) || [];
          return Response.json(
            { entries: entries.slice(0, 15) },
            { headers: { 'Cache-Control': 'no-store' } }
          );
        } catch (err) {
          console.error(JSON.stringify({ event: 'leaderboard_get_error', message: err.message }));
          return Response.json({ entries: [], error: 'Failed to load leaderboard' }, { status: 500 });
        }
      }

      if (request.method === 'POST') {
        try {
          const contentLen = Number(request.headers.get('content-length') || 0);
          if (contentLen > MAX_BODY_BYTES) {
            return Response.json({ error: 'Payload too large' }, { status: 413 });
          }
          const rawText = await request.text();
          if (rawText.length > MAX_BODY_BYTES) {
            return Response.json({ error: 'Payload too large' }, { status: 413 });
          }

          const body = JSON.parse(rawText);
          const score = Math.floor(Number(body.score));
          const wave = Math.max(1, Math.min(999, Math.floor(Number(body.wave || 1))));
          const name = sanitizeName(body.name);
          const ship = String(body.ship || 'Vanguard MK-I').slice(0, 24);
          const mode = String(body.mode || 'arcade').slice(0, 16);

          if (!Number.isFinite(score) || score <= 0 || score > 100000000) {
            return Response.json({ error: 'Invalid score' }, { status: 400 });
          }

          const existing = (await env.LEADERBOARD_KV.get(LEADERBOARD_KEY, 'json')) || [];
          existing.push({
            name,
            score,
            wave,
            ship,
            mode,
            ts: Date.now()
          });
          existing.sort((a, b) => b.score - a.score);
          const top = existing.slice(0, 20);

          ctx.waitUntil(env.LEADERBOARD_KV.put(LEADERBOARD_KEY, JSON.stringify(top)));
          console.log(JSON.stringify({ event: 'leaderboard_submit', name, score, wave, mode }));

          return Response.json(
            { ok: true, entries: top.slice(0, 15) },
            { headers: { 'Cache-Control': 'no-store' } }
          );
        } catch (err) {
          console.error(JSON.stringify({ event: 'leaderboard_post_error', message: err.message }));
          return Response.json({ error: 'Invalid request' }, { status: 400 });
        }
      }

      return new Response('Method Not Allowed', { status: 405 });
    }

    return env.ASSETS.fetch(request);
  }
};
