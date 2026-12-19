import { send, guard } from '../lib/core.js';
import { searchEvents, searchJobs, mailDigest } from '../lib/tasks.js';
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const what = new URL(req.url, 'http://x').searchParams.get('what');
  try {
    if (what === 'events') return send(res, 200, { found: await searchEvents() });
    if (what === 'jobs') return send(res, 200, { found: await searchJobs() });
    if (what === 'digest') return send(res, 200, await mailDigest());
    send(res, 400, { error: 'Richiesta non valida' });
  } catch (e) { send(res, e.status === 429 ? 429 : 500, { error: e.status === 429 ? 'Limite gratuito di oggi raggiunto' : e.message }); }
}
