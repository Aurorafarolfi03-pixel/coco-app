# Coco 🐾 — guida per mettere online l'app

Coco è la tua assistente personale: email, calendario, to-do, studio, tesi, lavoro, eventi a Londra, ricette, sonno.
Funziona come app su Mac e iPhone, è gratis e non serve il terminale: si fa tutto dal browser.

Ci vuole circa un'ora. Segui i passi in ordine e tieni aperta una nota dove incollare le chiavi che copi.

---

## Passo 1 — Supabase (il database)

1. Vai su **supabase.com**, premi **Start your project** ed entra con GitHub.
2. **New project**: nome `coco`, scegli una password per il database (salvala), regione **London**. Premi **Create**.
3. Quando è pronto, nel menu a sinistra apri **SQL Editor**.
4. Apri il file `supabase.sql` di questo progetto, copia tutto, incollalo e premi **Run**. Deve dire *Success*.
5. Vai in **Project Settings → API Keys** e copia nella tua nota:
   - la chiave sotto **Secret keys** (inizia con `sb_secret_`) → sarà `SUPABASE_SERVICE_KEY`
   - l'indirizzo del progetto, `https://<id-del-progetto>.supabase.co` (lo trovi in **Project Settings → Data API**) → sarà `SUPABASE_URL`

   ⚠️ La chiave secret è segreta: non mandarla a nessuno.

## Passo 2 — Gemini (il cervello di Coco, gratis)

1. Vai su **aistudio.google.com** ed entra con il tuo account Google.
2. Premi **Get API key → Create API key**.
3. Copia la chiave → sarà `GEMINI_API_KEY`.

## Passo 3 — Vercel (mette l'app online)

1. Vai su **vercel.com** ed entra con GitHub (piano **Hobby**, gratis).
2. **Add New → Project**, scegli il repository `coco-app` e premi **Import**.
3. Apri **Environment Variables** e aggiungi queste righe (nome a sinistra, valore a destra):

   | Nome | Valore |
   |---|---|
   | `APP_PASSWORD` | una password a tua scelta per entrare nell'app |
   | `SUPABASE_URL` | dal passo 1 |
   | `SUPABASE_SERVICE_KEY` | dal passo 1 |
   | `GEMINI_API_KEY` | dal passo 2 |
   | `CRON_SECRET` | una frase lunga a caso, es. `coco-bassotto-matcha-2027-xyz` |

4. Premi **Deploy**. Alla fine Vercel ti dà un indirizzo tipo `https://coco-app-xxxx.vercel.app`. Copialo.

A questo punto l'app funziona già (tranne Gmail e Calendar). Puoi aprirla ed entrare con la tua `APP_PASSWORD`.

## Passo 4 — Google Cloud (per leggere Gmail e Calendar)

1. Vai su **console.cloud.google.com** ed entra con l'account Gmail che vuoi collegare.
2. In alto premi il selettore dei progetti → **New project** → nome `Coco` → **Create**. Assicurati che sia selezionato.
3. Cerca **Gmail API** nella barra in alto → **Enable**. Poi cerca **Google Calendar API** → **Enable**.
4. Cerca **Google Auth Platform** (o *OAuth consent screen*) → **Get started**:
   - App name `Coco`, la tua email come supporto → **Next**
   - Audience: **External** → **Next**
   - Contatto: la tua email → **Next** → accetta → **Create**
5. Nella sezione **Audience**, sotto **Test users**, premi **Add users** e aggiungi la tua email Gmail.
6. Nella sezione **Clients** premi **Create client**:
   - Application type: **Web application**, nome `Coco`
   - **Authorized redirect URIs** → **Add URI** → incolla il tuo indirizzo Vercel seguito da `/api/google/callback`, ad esempio `https://coco-app-xxxx.vercel.app/api/google/callback`
   - **Create**, poi copia **Client ID** e **Client secret**.
7. Torna su Vercel → il tuo progetto → **Settings → Environment Variables** e aggiungi:

   | Nome | Valore |
   |---|---|
   | `GOOGLE_CLIENT_ID` | il Client ID |
   | `GOOGLE_CLIENT_SECRET` | il Client secret |

8. Vai su **Deployments**, premi i tre puntini sull'ultimo → **Redeploy**.

## Passo 5 — Primo avvio

1. Apri il tuo indirizzo Vercel ed entra con la password.
2. Premi **Collega Google**. Google dirà *"Google non ha verificato questa app"*: è normale, l'app è tua. Premi **Avanzate → Vai a Coco** e consenti tutto.
3. Premi **Attiva notifiche** (sull'iPhone fallo dopo il passo 6).

## Passo 6 — Installa l'app

- **Mac (Safari):** apri l'app → menu **File → Aggiungi al Dock**.
- **Mac (Chrome):** icona di installazione a destra nella barra dell'indirizzo → **Installa**.
- **iPhone (Safari):** apri l'app → **Condividi** → **Aggiungi alla schermata Home**. Aprila dall'icona di Coco e premi **Attiva notifiche**.

## Passo 7 — Coco su Telegram (ti scrive lei per prima)

1. Su Telegram apri **@BotFather**, scrivi `/newbot`, scegli un nome (es. `Coco`) e un nome utente che finisce con `bot` (es. `coco_aurora_bot`).
2. BotFather ti dà un **token** (tipo `123456:ABC...`). Copialo.
3. Su Vercel → progetto → **Settings → Environment Variables** aggiungi `TELEGRAM_BOT_TOKEN` con quel token, poi **Deployments → ⋯ → Redeploy**.
4. Apri l'app di Coco e premi **Collega Telegram**, poi **Apri Coco su Telegram** e premi **Avvia**.

Da quel momento Coco ti scrive ogni mattina e ogni sera, e puoi chattarci quando vuoi.

---

## Cosa fa Coco da sola

| Quando | Cosa |
|---|---|
| Ogni sera (alle 18 d'inverno, alle 19 d'estate) | Legge le email del giorno, aggiunge alla to-do quelle con cose da fare e ti manda una notifica. Apri l'app e scegli cosa cestinare. |
| Ogni mattina | Cerca eventi e opportunità a Londra e offerte di lavoro adatte a te, e ti avvisa se trova qualcosa. |

L'orario esatto può variare di qualche minuto, entro l'ora.

## Da sapere

- **Gmail va ricollegato ogni 7 giorni.** Google lo chiede per le app personali non verificate. Quando scade, Coco ti avvisa: premi di nuovo **Collega Google**.
- **Limiti gratuiti di Gemini:** se un giorno lo usi tantissimo, può dire "limite raggiunto". Riprova più tardi o il giorno dopo.
- **Privacy:** con il piano gratuito Google può usare i testi inviati a Gemini per migliorare i suoi modelli. Non scrivere dati sensibili in chat.
- **Costo:** 0 € finché resti nei piani gratuiti di Vercel, Supabase e Gemini.

## Come è fatto (per chi modificherà il codice)

- `public/` — l'app (HTML, icone, service worker per notifiche e installazione)
- `api/` — funzioni server su Vercel: login, dati, AI, Google, foto, notifiche, ricerche, routine (`api/cron`)
- `lib/core.js` — database Supabase, Gemini, Google, notifiche push
- `lib/tasks.js` — ricerca eventi, ricerca lavoro, riepilogo email
- `vercel.json` — orari delle routine (in UTC)
- `supabase.sql` — tabelle del database
