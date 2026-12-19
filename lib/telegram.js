// Coco su Telegram: invio messaggi e cervello della chat (Gemini con strumenti).
import crypto from 'node:crypto';
import { db, secrets, gemini, londonNow, uid, trashThread, upcomingEvents } from './core.js';

const TOKEN = () => process.env.TELEGRAM_BOT_TOKEN || '';
export const webhookSecret = () => crypto.createHmac('sha256', TOKEN()).update('coco-webhook').digest('hex').slice(0, 48);

export async function tg(method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(`Telegram: ${d.description || r.status}`);
  return d.result;
}
export async function ownerChat() { return secrets.get('telegram_chat'); }
// Manda un messaggio alla proprietaria, se Telegram è collegato. Spezza i testi lunghi.
export async function say(text) {
  const chat = await ownerChat();
  if (!chat || !TOKEN()) return false;
  for (let i = 0; i < text.length; i += 3900) await tg('sendMessage', { chat_id: chat, text: text.slice(i, i + 3900), disable_web_page_preview: true });
  return true;
}

const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '');
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(Date.UTC(y, m - 1, d + n)); return x.toISOString().slice(0, 10); };
const it = (s) => (s ? new Date(s + 'T12:00:00Z').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '');
async function cats() { return ((await db.get('settings', 'cats')) || {}).list || ['Uni', 'Lavoro', 'Personale', 'Social', 'Shopping', 'Casa']; }

// ---------- strumenti che Coco può usare in chat ----------
const TOOLS = [
  { name: 'add_task', description: 'Aggiunge una task alla to-do', parameters: { type: 'OBJECT', properties: { title: { type: 'STRING' }, category: { type: 'STRING' }, due: { type: 'STRING', description: 'YYYY-MM-DD, opzionale' }, today: { type: 'BOOLEAN', description: 'true se è da fare oggi' } }, required: ['title'] } },
  { name: 'complete_task', description: 'Segna come fatta la task il cui titolo contiene il testo dato', parameters: { type: 'OBJECT', properties: { text: { type: 'STRING' } }, required: ['text'] } },
  { name: 'add_deadline', description: 'Aggiunge una scadenza universitaria', parameters: { type: 'OBJECT', properties: { title: { type: 'STRING' }, date: { type: 'STRING', description: 'YYYY-MM-DD' }, type: { type: 'STRING', enum: ['Quiz', 'Esame', 'Consegna', 'Lezione'] } }, required: ['title', 'date'] } },
  { name: 'add_shopping', description: 'Aggiunge articoli alla lista della spesa', parameters: { type: 'OBJECT', properties: { items: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['items'] } },
  { name: 'show_shopping', description: 'Mostra la lista della spesa', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'log_sleep', description: 'Registra il sonno di una notte', parameters: { type: 'OBJECT', properties: { date: { type: 'STRING', description: 'YYYY-MM-DD della sera in cui è andata a letto' }, bed: { type: 'STRING', description: 'HH:MM' }, wake: { type: 'STRING', description: 'HH:MM' } }, required: ['bed', 'wake'] } },
  { name: 'get_overview', description: 'Legge task aperte, scadenze, calendario dei prossimi giorni, eventi e lavori trovati, meal plan di oggi', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'trash_emails', description: "Sposta nel cestino le email indicate per numero, secondo l'ultimo riepilogo serale", parameters: { type: 'OBJECT', properties: { numbers: { type: 'ARRAY', items: { type: 'INTEGER' } } }, required: ['numbers'] } },
];

async function runTool(name, a) {
  const { date } = londonNow();
  if (name === 'add_task') {
    const c = await cats(); const id = uid();
    await db.set('tasks', id, { id, title: String(a.title), cat: c.includes(a.category) ? a.category : 'Personale', due: isDate(a.due) ? a.due : '', done: false, today: a.today ? date : null, created: Date.now() });
    return 'aggiunta';
  }
  if (name === 'complete_task') {
    const t = (await db.list('tasks')).find((x) => !x.done && x.title.toLowerCase().includes(String(a.text).toLowerCase()));
    if (!t) return 'non trovata';
    await db.set('tasks', t.id, { ...t, done: true, doneAt: date });
    return `fatta: ${t.title}`;
  }
  if (name === 'add_deadline') {
    if (!isDate(a.date)) return 'data non valida';
    const id = uid(); await db.set('deadlines', id, { id, title: String(a.title), date: a.date, type: a.type || 'Esame' });
    return 'aggiunta';
  }
  if (name === 'add_shopping') {
    for (const x of a.items || []) { const id = uid(); await db.set('shopping', id, { id, item: String(x), qty: '', aisle: 'Altro', done: false, manual: true }); }
    return 'aggiunti';
  }
  if (name === 'show_shopping') return (await db.list('shopping')).filter((x) => !x.done).map((x) => `${x.item} ${x.qty || ''}`.trim());
  if (name === 'log_sleep') {
    const d = isDate(a.date) ? a.date : addDays(date, -1);
    const [bh, bm] = String(a.bed).split(':').map(Number), [wh, wm] = String(a.wake).split(':').map(Number);
    let m = wh * 60 + wm - (bh * 60 + bm); if (m <= 0) m += 1440;
    const hours = Math.round(m / 6) / 10;
    await db.set('sleep', d, { id: d, date: d, bed: a.bed, wake: a.wake, hours, q: 3 });
    return `${hours} ore`;
  }
  if (name === 'get_overview') return overview();
  if (name === 'trash_emails') {
    const dg = (await db.get('digest', 'last')) || {};
    const order = dg.order || [];
    const done = [];
    for (const n of a.numbers || []) { const id = order[n - 1]; if (id) { try { await trashThread(id); done.push(n); } catch {} } }
    return done.length ? `cestinate: ${done.join(', ')}` : 'nessuna email trovata con quei numeri';
  }
  return 'strumento sconosciuto';
}

export async function overview() {
  const { date } = londonNow();
  const [tasks, deadlines, events, jp, meals, recipes] = await Promise.all([db.list('tasks'), db.list('deadlines'), db.list('events'), db.get('settings', 'jobprofile'), db.list('meals'), db.list('recipes')]);
  let calendar = [];
  try { calendar = (await upcomingEvents(3)).map((e) => ({ title: e.title, when: e.start })); } catch { calendar = 'Google non collegato'; }
  return {
    today: date,
    tasks: tasks.filter((t) => !t.done).map((t) => ({ title: t.title, cat: t.cat, due: t.due, today: t.today === date })).slice(0, 40),
    deadlines: deadlines.filter((d) => d.date >= date).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 10),
    calendar,
    newEvents: events.filter((e) => e.found === date || e.saved).map((e) => ({ title: e.title, date: e.date, url: e.url })).slice(0, 10),
    topJobs: (jp?.results || []).filter((j) => j.score >= 7).slice(0, 5).map((j) => ({ title: j.title, company: j.company, url: j.url })),
    meals: meals.filter((m) => m.date === date).map((m) => ({ slot: m.slot, recipe: recipes.find((r) => r.id === m.recipe)?.name })),
  };
}

// ---------- conversazione ----------
export async function chat(text) {
  const { date } = londonNow();
  const name = ((await db.get('settings', 'profile')) || {}).name || 'Coco';
  const hist = ((await db.get('settings', 'tgchat')) || {}).msgs || [];
  const contents = [...hist, { role: 'user', parts: [{ text }] }];
  const system = `Sei ${name}, un bassotto fashion che fa da assistente personale a una studentessa universitaria a Londra. Scrivi in italiano, come in chat: breve, affettuoso, un po' sfacciato, qualche emoji. Oggi è ${date} (ora di Londra). Usa gli strumenti per fare le cose e per leggere i dati: non inventare impegni, email o eventi. Le categorie della to-do sono: ${(await cats()).join(', ')}. Testo semplice, niente markdown.`;
  let reply = '';
  for (let round = 0; round < 6; round++) {
    const r = await gemini({ contents, system, tools: [{ functionDeclarations: TOOLS }] });
    const calls = r.parts.filter((p) => p.functionCall);
    if (!calls.length) { reply = r.text || '🐾'; break; }
    contents.push({ role: 'model', parts: r.parts });
    const out = [];
    for (const c of calls) {
      let result; try { result = await runTool(c.functionCall.name, c.functionCall.args || {}); } catch (e) { result = 'errore: ' + e.message; }
      out.push({ functionResponse: { name: c.functionCall.name, response: { result } } });
    }
    contents.push({ role: 'user', parts: out });
  }
  const keep = [...hist, { role: 'user', parts: [{ text }] }, { role: 'model', parts: [{ text: reply }] }].slice(-12);
  await db.set('settings', 'tgchat', { msgs: keep });
  return reply;
}

// ---------- messaggi automatici ----------
export async function morningMessage({ events = 0, jobs = 0 } = {}) {
  const o = await overview();
  const name = ((await db.get('settings', 'profile')) || {}).name || 'Coco';
  const due = o.tasks.filter((t) => t.today || (t.due && t.due <= o.today));
  const dl = o.deadlines.filter((d) => d.date <= addDays(o.today, 3));
  const lines = [`☀️ Buongiorno! Sono ${name}.`];
  if (Array.isArray(o.calendar) && o.calendar.length) lines.push('', '📅 In calendario:', ...o.calendar.filter((c) => String(c.when).slice(0, 10) === o.today).map((c) => `• ${c.when.length > 10 ? new Date(c.when).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) + ' ' : ''}${c.title}`));
  lines.push('', due.length ? '✅ Da fare oggi:' : '✅ Nessuna task urgente oggi.', ...due.map((t) => `• ${t.title}`));
  if (dl.length) lines.push('', '⏰ Scadenze vicine:', ...dl.map((d) => `• ${d.title} (${it(d.date)})`));
  if (events) lines.push('', `🎟 Ho trovato ${events} nuovi eventi a Londra:`, ...o.newEvents.slice(0, 5).map((e) => `• ${e.title}${e.date ? ' (' + it(e.date) + ')' : ''}${e.url ? '\n  ' + e.url : ''}`));
  if (jobs) lines.push('', `💼 ${jobs} offerte molto adatte a te:`, ...o.topJobs.map((j) => `• ${j.title} · ${j.company}${j.url ? '\n  ' + j.url : ''}`));
  if (o.meals.length) lines.push('', '🍝 Oggi mangi:', ...o.meals.map((m) => `• ${m.slot}: ${m.recipe}`));
  lines.push('', 'Scrivimi quando vuoi 🐾');
  return say(lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n'));
}

export async function eveningMessage(d) {
  if (!d.count) return say('🌙 Oggi nessuna email nuova. Goditi la serata 🐾');
  const dg = (await db.get('digest', 'last')) || {};
  const groups = dg.groups || {};
  const mails = dg.mails || [];
  const label = { 'da fare': '📌', 'da leggere': '📖', 'da cancellare': '🗑' };
  const lines = [`🌙 Le tue email di oggi (${d.count}):`, ''];
  mails.forEach((m, i) => { const g = groups[m.id] || {}; lines.push(`${i + 1}. ${label[g.group] || '•'} ${m.from}: ${m.subject}${g.note ? '\n   ' + g.note : ''}`); });
  if (d.todo) lines.push('', `Ho aggiunto ${d.todo} cose da fare alla tua to-do.`);
  const sug = mails.map((m, i) => (groups[m.id]?.group === 'da cancellare' ? i + 1 : 0)).filter(Boolean);
  lines.push('', sug.length ? `Quali cancello? Ti suggerisco: cancella ${sug.join(', ')}` : 'Vuoi che ne cancelli qualcuna? Scrivimi i numeri, es. "cancella 2, 5"');
  return say(lines.join('\n'));
}
