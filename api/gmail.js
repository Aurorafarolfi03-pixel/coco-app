import { send, body, guard, recentMails, trashThread, upcomingEvents, secrets } from '../lib/core.js';
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const what = req.query?.what || new URL(req.url, 'http://x').searchParams.get('what');
  try {
    if (what === 'status') return send(res, 200, { connected: !!(await secrets.get('google_refresh')) });
    if (what === 'mails') return send(res, 200, { mails: await recentMails(24) });
    if (what === 'events') return send(res, 200, { events: await upcomingEvents(7) });
    if (what === 'trash' && req.method === 'POST') {
      const { ids = [] } = await body(req);
      let ok = 0;
      for (const id of ids.slice(0, 50)) { try { await trashThread(id); ok++; } catch {} }
      return send(res, 200, { ok });
    }
    send(res, 400, { error: 'Richiesta non valida' });
  } catch (e) { send(res, e.code === 'google_not_connected' ? 409 : 500, { error: e.message, code: e.code }); }
}
