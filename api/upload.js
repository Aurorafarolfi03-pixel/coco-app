import { send, body, guard, uploadPhoto } from '../lib/core.js';
export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    const { data, type } = await body(req);
    const buf = Buffer.from(String(data || ''), 'base64');
    if (!buf.length || buf.length > 3.5e6) return send(res, 400, { error: 'Foto troppo grande' });
    send(res, 200, { url: await uploadPhoto(buf, /^image\//.test(type) ? type : 'image/jpeg') });
  } catch (e) { send(res, 500, { error: e.message }); }
}
