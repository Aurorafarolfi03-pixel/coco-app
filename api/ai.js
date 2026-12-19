import { send, body, guard, gemini } from '../lib/core.js';
// Il browser manda la conversazione; qui aggiungiamo la chiave di Gemini.
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    const b = await body(req);
    const tools = [];
    if (b.urls) tools.push({ url_context: {} });
    if (b.search) tools.push({ google_search: {} });
    if (b.functions?.length) tools.push({ functionDeclarations: b.functions });
    let r;
    try { r = await gemini({ contents: b.contents, system: b.system, tools, json: b.json }); }
    catch (e) {
      if (b.urls && e.status === 400) r = await gemini({ contents: b.contents, system: b.system, tools: [{ google_search: {} }] });
      else throw e;
    }
    send(res, 200, r);
  } catch (e) {
    send(res, e.status === 429 ? 429 : 500, { error: e.status === 429 ? 'Limite gratuito di oggi raggiunto: riprova più tardi' : e.message });
  }
}
