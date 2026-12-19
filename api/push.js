import { send, body, guard, db, vapidPublic, notify } from '../lib/core.js';
import crypto from 'node:crypto';
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    if (req.method === 'GET') return send(res, 200, { key: await vapidPublic() });
    const b = await body(req);
    if (b.test) return send(res, 200, { sent: await notify('Coco', 'Le notifiche funzionano! 🐾') });
    if (!b.sub?.endpoint) return send(res, 400, { error: 'Iscrizione non valida' });
    const id = crypto.createHash('sha256').update(b.sub.endpoint).digest('hex').slice(0, 24);
    await db.set('push', id, { id, sub: b.sub });
    send(res, 200, { ok: true });
  } catch (e) { send(res, 500, { error: e.message }); }
}
