import { send, body, guard, db } from '../lib/core.js';
const COLS = new Set(['tasks','deadlines','study','papers','internships','events','recipes','meals','shopping','sleep','thatgirl','settings','digest']);
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    if (req.method === 'GET') return send(res, 200, { items: await db.all() });
    const b = await body(req);
    if (!COLS.has(b.col) || !b.id) return send(res, 400, { error: 'Richiesta non valida' });
    if (req.method === 'POST') await db.set(b.col, String(b.id), b.data);
    else if (req.method === 'DELETE') await db.del(b.col, String(b.id));
    send(res, 200, { ok: true });
  } catch (e) { send(res, 500, { error: e.message }); }
}
