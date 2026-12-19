import { send, body, checkPassword, loginCookie, authed } from '../lib/core.js';
export default async function handler(req, res) {
  if (req.method === 'GET') return send(res, 200, { ok: authed(req) });
  const { password } = await body(req);
  if (!checkPassword(password)) return send(res, 401, { error: 'Password sbagliata' });
  res.setHeader('Set-Cookie', loginCookie());
  send(res, 200, { ok: true });
}
