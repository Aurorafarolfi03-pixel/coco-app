// Funzioni condivise: database (Supabase), login, Gemini, Google, notifiche.
import crypto from 'node:crypto';
import webpush from 'web-push';

const env = (k, d) => process.env[k] || d;

// ---------- risposta e lettura del corpo ----------
export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}
export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const s = Buffer.concat(chunks).toString('utf8');
  return s ? JSON.parse(s) : {};
}

// ---------- login con password ----------
const token = () => crypto.createHmac('sha256', env('APP_PASSWORD', '')).update('coco-v1').digest('hex');
export function checkPassword(p) {
  const a = Buffer.from(String(p || '')), b = Buffer.from(env('APP_PASSWORD', ''));
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}
export function loginCookie() {
  return `coco=${token()}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
}
export function authed(req) {
  const m = /(?:^|;\s*)coco=([a-f0-9]+)/.exec(req.headers.cookie || '');
  return !!(m && env('APP_PASSWORD') && m[1] === token());
}
export function guard(req, res) {
  if (authed(req)) return true;
  send(res, 401, { error: 'login' });
  return false;
}
export function isCron(req) {
  const s = env('CRON_SECRET');
  return !!s && req.headers.authorization === `Bearer ${s}`;
}

// ---------- Supabase (REST, senza librerie) ----------
const SB = () => env('SUPABASE_URL', '').replace(/\/$/, '');
// Le chiavi nuove (sb_secret_...) vanno solo nell'header apikey; quelle vecchie (JWT) anche in Authorization.
const keyHeaders = () => {
  const k = env('SUPABASE_SERVICE_KEY', '');
  return k.startsWith('sb_') ? { apikey: k } : { apikey: k, Authorization: `Bearer ${k}` };
};
const sbHeaders = (extra = {}) => ({ ...keyHeaders(), 'Content-Type': 'application/json', ...extra });
async function sb(path, opts = {}) {
  const r = await fetch(`${SB()}/rest/v1/${path}`, { ...opts, headers: sbHeaders(opts.headers) });
  if (!r.ok) throw new Error(`Database: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
export const db = {
  all: () => sb('items?select=col,id,data'),
  list: (col) => sb(`items?select=id,data&col=eq.${encodeURIComponent(col)}`).then((r) => r.map((x) => x.data)),
  get: async (col, id) => (await sb(`items?select=data&col=eq.${encodeURIComponent(col)}&id=eq.${encodeURIComponent(id)}`))[0]?.data || null,
  set: (col, id, data) => sb('items', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ col, id, data, updated_at: new Date().toISOString() }),
  }),
  del: (col, id) => sb(`items?col=eq.${encodeURIComponent(col)}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
export const secrets = {
  get: async (k) => (await sb(`secrets?select=value&key=eq.${encodeURIComponent(k)}`))[0]?.value || null,
  set: (k, value) => sb('secrets', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ key: k, value }) }),
};
export async function uploadPhoto(buf, type) {
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.jpg`;
  const r = await fetch(`${SB()}/storage/v1/object/photos/${name}`, {
    method: 'POST',
    headers: { ...keyHeaders(), 'Content-Type': type || 'image/jpeg' },
    body: buf,
  });
  if (!r.ok) throw new Error(`Foto: ${r.status} ${await r.text()}`);
  return `${SB()}/storage/v1/object/public/photos/${name}`;
}

// ---------- Gemini (piano gratuito) ----------
const MODEL = () => env('GEMINI_MODEL', 'gemini-flash-latest');
export async function gemini({ contents, system, tools, json }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`;
  const payload = { contents };
  if (system) payload.systemInstruction = { parts: [{ text: system }] };
  if (tools && tools.length) payload.tools = tools;
  if (json && !(tools && tools.length)) payload.generationConfig = { responseMimeType: 'application/json' };
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_API_KEY') },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data?.error?.message || `Gemini ${r.status}`);
    e.status = r.status;
    throw e;
  }
  const cand = data.candidates?.[0] || {};
  const parts = cand.content?.parts || [];
  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  const sources = (cand.groundingMetadata?.groundingChunks || []).map((c) => c.web).filter(Boolean).map((w) => ({ url: w.uri, title: w.title }));
  return { text, parts, sources };
}
// Testo -> JSON anche quando il modello aggiunge parole intorno.
export function parseJSON(text) {
  const t = String(text || '').replace(/```(?:json)?/g, '');
  try { return JSON.parse(t); } catch {}
  const s = Math.min(...['[', '{'].map((c) => { const i = t.indexOf(c); return i < 0 ? Infinity : i; }));
  const e = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
  if (s === Infinity || e < s) return null;
  try { return JSON.parse(t.slice(s, e + 1)); } catch { return null; }
}
export async function ask(prompt, { search = false, urls = false } = {}) {
  const tools = [];
  if (urls) tools.push({ url_context: {} });
  if (search) tools.push({ google_search: {} });
  const contents = [{ role: 'user', parts: [{ text: prompt }] }];
  try {
    return await gemini({ contents, tools, json: !tools.length });
  } catch (e) {
    if (urls && e.status === 400) return gemini({ contents, tools: [{ google_search: {} }] });
    throw e;
  }
}

// ---------- Google (Gmail e Calendar) ----------
export const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/calendar.readonly';
export const origin = (req) => `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
export async function googleToken() {
  const refresh = await secrets.get('google_refresh');
  if (!refresh) { const e = new Error('Google non collegato'); e.code = 'google_not_connected'; throw e; }
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: refresh, grant_type: 'refresh_token' }),
  });
  const d = await r.json();
  if (!r.ok) { const e = new Error('Collegamento Google scaduto: ricollegalo'); e.code = 'google_not_connected'; throw e; }
  return d.access_token;
}
async function g(tokenStr, url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${tokenStr}`, ...(opts.headers || {}) } });
  if (!r.ok) throw new Error(`Google ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : {};
}
export async function recentMails(hours = 24) {
  const t = await googleToken();
  const q = encodeURIComponent(`in:inbox newer_than:${Math.ceil(hours / 24)}d`);
  const list = await g(t, `https://gmail.googleapis.com/gmail/v1/users/me/threads?maxResults=40&q=${q}`);
  const threads = list.threads || [];
  const out = await Promise.all(threads.map(async (th) => {
    const d = await g(t, `https://gmail.googleapis.com/gmail/v1/users/me/threads/${th.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`);
    const m = (d.messages || []).slice(-1)[0] || {};
    const h = (n) => (m.payload?.headers || []).find((x) => x.name.toLowerCase() === n)?.value || '';
    return { id: th.id, subject: h('subject'), from: h('from').replace(/<.*>/, '').replace(/"/g, '').trim() || h('from'), snippet: decode(m.snippet || th.snippet || ''), date: Number(m.internalDate) || 0, url: `https://mail.google.com/mail/u/0/#inbox/${th.id}` };
  }));
  return out.sort((a, b) => b.date - a.date);
}
const decode = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
export async function trashThread(id) {
  const t = await googleToken();
  await g(t, `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(id)}/trash`, { method: 'POST' });
}
export async function upcomingEvents(days = 7) {
  const t = await googleToken();
  const now = new Date(), end = new Date(Date.now() + days * 864e5);
  const p = new URLSearchParams({ timeMin: now.toISOString(), timeMax: end.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '40' });
  const d = await g(t, `https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`);
  return (d.items || []).map((e) => ({ title: e.summary || '(senza titolo)', start: e.start?.dateTime || e.start?.date || '', allDay: !e.start?.dateTime, place: e.location || '' }));
}

// ---------- notifiche push ----------
async function vapid() {
  let k = await secrets.get('vapid');
  if (!k) { k = webpush.generateVAPIDKeys(); await secrets.set('vapid', k); }
  webpush.setVapidDetails('mailto:coco@example.com', k.publicKey, k.privateKey);
  return k;
}
export async function vapidPublic() { return (await vapid()).publicKey; }
export async function notify(title, text, url = '/#oggi') {
  await vapid();
  const subs = await db.list('push');
  for (const s of subs) {
    try { await webpush.sendNotification(s.sub, JSON.stringify({ title, body: text, url })); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await db.del('push', s.id); }
  }
  return subs.length;
}

// ---------- utilità date (ora di Londra) ----------
export function londonNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
export const uid = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
