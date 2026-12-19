import { send, isCron, notify } from '../../lib/core.js';
import { mailDigest } from '../../lib/tasks.js';
import { eveningMessage, say } from '../../lib/telegram.js';
export const config = { maxDuration: 60 };
// Gira una volta al giorno alle 18 UTC: a Londra sono le 18 d'inverno e le 19 d'estate.
export default async function handler(req, res) {
  if (!isCron(req)) return send(res, 401, { error: 'no' });
  try {
    const d = await mailDigest();
    await eveningMessage(d).catch(() => {});
    if (d.count) await notify('Coco 🐾 le tue email di oggi', `${d.count} email, ${d.todo} cose da fare aggiunte alla to-do${d.trash ? `, ${d.trash} probabilmente da cancellare` : ''}. Tocca per scegliere cosa cestinare.`, '/#oggi');
    send(res, 200, d);
  } catch (e) {
    if (e.code === 'google_not_connected') { await notify('Coco 🐾', 'Il collegamento a Gmail è scaduto: aprimi e premi "Collega Google".'); await say('🐾 Non riesco a leggere le tue email: apri l\'app e premi "Collega Google".').catch(() => {}); }
    send(res, 500, { error: e.message });
  }
}
