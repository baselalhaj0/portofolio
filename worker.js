// API for the park: stores visitors' names in D1. Static files are served from ./public by the assets layer;
// only requests that match no file (like /api/people) reach this worker.

const NAME_RE = /^[\p{L}\p{N} ._-]{1,16}$/u;
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/people') return new Response('Not found', { status: 404 });

    // shortcut: creating the table lazily costs one tiny query per request; move to a migration if traffic grows
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, gender TEXT NOT NULL CHECK (gender IN ('f','m')), created_at INTEGER NOT NULL)",
    ).run();

    if (req.method === 'GET') {
      // LIMIT must match API_LIMIT in public/game.js
      const { results } = await env.DB.prepare('SELECT id, name, gender FROM people ORDER BY id DESC LIMIT 300').all();
      return json(results);
    }

    if (req.method === 'POST') {
      let body;
      try { body = await req.json(); } catch { return json({ error: 'invalid json' }, 400); }
      const name = String(body?.name ?? '').trim().replace(/\s+/g, ' ');
      const gender = body?.gender;
      if (!NAME_RE.test(name)) return json({ error: 'invalid name' }, 400);
      if (gender !== 'f' && gender !== 'm') return json({ error: 'invalid gender' }, 400);
      const row = await env.DB.prepare('INSERT INTO people (name, gender, created_at) VALUES (?, ?, ?) RETURNING id, name, gender')
        .bind(name, gender, Date.now()).first();
      return json(row, 201);
    }

    return json({ error: 'method not allowed' }, 405);
  },
};
