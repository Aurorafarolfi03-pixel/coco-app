import { send, isCron, notify } from '../../lib/core.js';
import { searchEvents, searchJobs } from '../../lib/tasks.js';
import { morningMessage } from '../../lib/telegram.js';
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  if (!isCron(req)) return send(res, 401, { error: 'no' });
  const out = {};
  try { out.events = await searchEvents(); } catch (e) { out.eventsError = e.message; }
  try { out.jobs = await searchJobs(); } catch (e) { out.jobsError = e.message; }
  const parts = [out.events ? `${out.events} nuovi eventi a Londra` : '', out.jobs ? `${out.jobs} offerte molto adatte a te` : ''].filter(Boolean);
  const sent = await morningMessage({ events: out.events || 0, jobs: out.jobs || 0 }).catch(() => false);
  if (!sent && parts.length) await notify('Coco 🐾 buongiorno!', `Ho trovato ${parts.join(' e ')}.`, out.jobs ? '/#internship' : '/#eventi');
  send(res, 200, out);
}
