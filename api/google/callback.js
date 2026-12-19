import { authed, origin, secrets } from '../../lib/core.js';
export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const state = /(?:^|;\s*)gstate=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
  const back = (msg) => { res.statusCode = 302; res.setHeader('Location', `/?google=${msg}#oggi`); res.end(); };
  if (!authed(req) || !state || state !== u.searchParams.get('state') || !u.searchParams.get('code')) return back('errore');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: u.searchParams.get('code'), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: `${origin(req)}/api/google/callback`, grant_type: 'authorization_code' }),
  });
  const d = await r.json();
  if (!r.ok || !d.refresh_token) return back('errore');
  await secrets.set('google_refresh', d.refresh_token);
  back('ok');
}
