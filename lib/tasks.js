// Lavori che Coco fa da solo: ricerca eventi, ricerca lavoro, riepilogo email.
import { db, ask, parseJSON, recentMails, londonNow, uid } from './core.js';

const DEFEV = ['Moda', 'Pop-up', 'Maratone e running', 'Networking', 'Lavori estivi', 'Lavori pagati', 'Internship'];
const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '');
const https = (u) => (/^https:\/\//i.test(u || '') ? String(u) : '');

export async function searchEvents() {
  const { date } = londonNow();
  const cfg = (await db.get('settings', 'evsearch')) || { cats: DEFEV, budget: 'tutti' };
  const cats = cfg.cats?.length ? cfg.cats : DEFEV;
  const r = await ask(`Oggi è ${date}. Cerca sul web eventi e opportunità REALI a Londra nelle prossime 6 settimane per una studentessa universitaria appassionata di moda, per queste categorie: ${cats.join(', ')}. ${cfg.budget === 'gratis' ? 'Solo eventi gratuiti.' : 'Gratis e a pagamento.'} Guarda Eventbrite, Time Out London, siti di brand e fashion, pagine di pop-up, corse e maratone, offerte di lavoro estivo o pagato e internship per studenti, e video TikTok indicizzati. Non inventare: includi solo ciò che hai trovato, con il link reale. Rispondi SOLO con un array JSON, massimo 15 elementi: [{"title":"","category":"una delle categorie","date":"YYYY-MM-DD o vuoto","deadline":"YYYY-MM-DD scadenza iscrizione o vuoto","place":"","price":"","description":"1-2 righe in italiano","url":"https://..."}]`, { search: true });
  const found = parseJSON(r.text);
  const existing = await db.list('events');
  let n = 0;
  for (const e of Array.isArray(found) ? found : []) {
    if (!e?.title) continue;
    const url = https(e.url);
    if ((url && existing.some((x) => x.url === url)) || existing.some((x) => x.title === e.title && x.date === e.date)) continue;
    const id = uid();
    const item = { id, title: String(e.title), cat: String(e.category || ''), date: isDate(e.date) ? e.date : '', deadline: isDate(e.deadline) ? e.deadline : '', place: String(e.place || ''), price: String(e.price || ''), desc: String(e.description || ''), url, source: 'web', saved: false, found: date };
    await db.set('events', id, item);
    existing.push(item);
    n++;
  }
  await db.set('settings', 'evsearch', { ...cfg, cats, lastRun: date });
  return n;
}

export async function searchJobs() {
  const { date } = londonNow();
  const p = (await db.get('settings', 'jobprofile')) || {};
  if (!p.text) return 0;
  const r = await ask(`Oggi è ${date}. Cerca offerte di lavoro, internship e opportunità pagate REALI e ancora aperte per questo profilo: "${p.text}". Cerca soprattutto su linkedin.com/jobs, poi sui siti carriere dei brand, Indeed, Glassdoor, Bright Network, Prospects, The Dots, Fashion Workie. Non inventare: solo annunci trovati, con il link reale. Dai a ognuno un punteggio di rilevanza da 1 a 10 rispetto al profilo e spiega perché in una riga in italiano. Rispondi SOLO con un array JSON, massimo 12, ordinato per punteggio: [{"title":"","company":"","place":"","deadline":"YYYY-MM-DD o vuoto","score":0,"why":"","url":"https://..."}]`, { search: true });
  const res = (parseJSON(r.text) || []).filter((j) => j?.title).map((j) => ({ title: String(j.title), company: String(j.company || ''), place: String(j.place || ''), deadline: isDate(j.deadline) ? j.deadline : '', score: Number(j.score) || 0, why: String(j.why || ''), url: https(j.url) })).sort((a, b) => b.score - a.score);
  await db.set('settings', 'jobprofile', { ...p, lastRun: date, results: res });
  return res.filter((j) => j.score >= 7).length;
}

export async function mailDigest() {
  const { date } = londonNow();
  const mails = await recentMails(24);
  if (!mails.length) { await db.set('digest', 'last', { date, groups: {}, count: 0 }); return { count: 0, todo: 0 }; }
  const cats = ((await db.get('settings', 'cats')) || {}).list || ['Uni', 'Lavoro', 'Personale', 'Social', 'Shopping', 'Casa'];
  const r = await ask(`Sei l'assistente di una studentessa universitaria. Oggi è ${date}. Classifica queste email. Rispondi SOLO con JSON: {"items":[{"id":"id email","group":"da fare|da leggere|da cancellare","note":"cosa chiede in max 12 parole, in italiano"}],"todo":[{"title":"azione concreta in italiano","category":"una tra ${cats.join(', ')}","due":"YYYY-MM-DD o vuoto"}]}. "da cancellare" = promozioni, newsletter, notifiche automatiche. Email: ${JSON.stringify(mails.map((m) => ({ id: m.id, from: m.from, subject: m.subject, snippet: m.snippet.slice(0, 200) })))}`);
  const out = parseJSON(r.text) || {};
  const groups = {};
  for (const it of out.items || []) if (it?.id) groups[it.id] = { group: String(it.group || ''), note: String(it.note || '') };
  let todo = 0;
  for (const t of out.todo || []) {
    if (!t?.title) continue;
    const id = uid();
    await db.set('tasks', id, { id, title: String(t.title), cat: cats.includes(t.category) ? t.category : cats[0], due: isDate(t.due) ? t.due : '', done: false, today: null, created: Date.now(), from: 'email' });
    todo++;
  }
  await db.set('digest', 'last', { date, groups, count: mails.length, order: mails.map((m) => m.id), mails: mails.map((m) => ({ id: m.id, from: m.from, subject: m.subject })) });
  return { count: mails.length, todo, trash: Object.values(groups).filter((g) => g.group === 'da cancellare').length };
}
