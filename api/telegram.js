import crypto from 'node:crypto';
import { send, body, guard, origin, secrets } from '../lib/core.js';
import { tg, chat, webhookSecret, say } from '../lib/telegram.js';
export const config = { maxDuration: 60 };
const startCode = () => crypto.createHmac('sha256', process.env.TELEGRAM_BOT_TOKEN || '').update('coco-start').digest('hex').slice(0, 16);

export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  // Dall'app: collega il bot (imposta il webhook e dà il link per iniziare).
  if (req.method === 'GET') {
    if (!guard(req, res)) return;
    if (!process.env.TELEGRAM_BOT_TOKEN) return send(res, 409, { error: 'Manca TELEGRAM_BOT_TOKEN su Vercel' });
    try {
      if (u.searchParams.get('setup')) await tg('setWebhook', { url: `${origin(req)}/api/telegram`, secret_token: webhookSecret(), allowed_updates: ['message'] });
      const me = await tg('getMe', {});
      return send(res, 200, { bot: me.username, link: `https://t.me/${me.username}?start=${startCode()}`, connected: !!(await secrets.get('telegram_chat')) });
    } catch (e) { return send(res, 500, { error: e.message }); }
  }
  // Da Telegram: messaggi in arrivo.
  if (req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret()) return send(res, 401, { error: 'no' });
  const upd = await body(req);
  const msg = upd.message;
  const text = String(msg?.text || '').trim();
  if (!msg || !text) return send(res, 200, { ok: true });
  const owner = await secrets.get('telegram_chat');
  try {
    if (text.startsWith('/start')) {
      if (text.split(' ')[1] === startCode()) {
        await secrets.set('telegram_chat', msg.chat.id);
        await tg('sendMessage', { chat_id: msg.chat.id, text: '🐾 Ciao! Sono Coco, ora sono collegata. Ogni mattina ti scrivo la giornata, ogni sera le email. Scrivimi quando vuoi: "cosa devo fare oggi?", "ho un esame il 15", "aggiungi latte alla spesa".' });
      } else if (String(owner) !== String(msg.chat.id)) {
        await tg('sendMessage', { chat_id: msg.chat.id, text: 'Sono un assistente privato 🐾' });
      }
      return send(res, 200, { ok: true });
    }
    if (String(owner) !== String(msg.chat.id)) return send(res, 200, { ok: true });
    await tg('sendChatAction', { chat_id: msg.chat.id, action: 'typing' }).catch(() => {});
    const reply = await chat(text);
    await say(reply);
  } catch (e) {
    await say(e.status === 429 ? 'Ho finito le energie gratuite di oggi 😴 riprova più tardi.' : 'Ops, qualcosa non ha funzionato: ' + e.message).catch(() => {});
  }
  send(res, 200, { ok: true });
}
