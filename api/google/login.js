import crypto from 'node:crypto';
import { authed, origin, GOOGLE_SCOPES } from '../../lib/core.js';
export default async function handler(req, res) {
  if (!authed(req)) { res.statusCode = 302; res.setHeader('Location', '/'); return res.end(); }
  const state = crypto.randomBytes(16).toString('hex');
  const p = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: `${origin(req)}/api/google/callback`, response_type: 'code', scope: GOOGLE_SCOPES, access_type: 'offline', prompt: 'consent', state });
  res.setHeader('Set-Cookie', `gstate=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  res.statusCode = 302;
  res.setHeader('Location', `https://accounts.google.com/o/oauth2/v2/auth?${p}`);
  res.end();
}
