import { send, guard, db, secrets } from '../lib/core.js';
// Controllo rapido della configurazione: dice cosa manca, senza mostrare le chiavi.
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const has = (k) => !!process.env[k];
  const checks = [
    { name: 'SUPABASE_URL', ok: /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(process.env.SUPABASE_URL || '') },
    { name: 'SUPABASE_SERVICE_KEY', ok: has('SUPABASE_SERVICE_KEY') },
    { name: 'GEMINI_API_KEY', ok: has('GEMINI_API_KEY') },
    { name: 'CRON_SECRET', ok: has('CRON_SECRET') },
    { name: 'GOOGLE_CLIENT_ID', ok: has('GOOGLE_CLIENT_ID') },
  ];
  try { await db.all(); checks.push({ name: 'database', ok: true }); } catch (e) { checks.push({ name: 'database', ok: false, error: e.message.slice(0, 160) }); }
  try { await secrets.get('x'); checks.push({ name: 'secrets', ok: true }); } catch (e) { checks.push({ name: 'secrets', ok: false, error: e.message.slice(0, 160) }); }
  send(res, 200, { checks });
}
