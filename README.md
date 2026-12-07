# 🎳 Spesa Bowling Lucca

PWA per la lista della spesa condivisa dello staff del Bowling Lucca.
Tutti aggiungono da telefono a fine turno, la lista è unica e aggiornata in tempo reale,
e chi fa la spesa genera un messaggio WhatsApp già ordinato per urgenza.

**Stack:** React + Vite + TypeScript · Tailwind · Supabase (Postgres + Realtime) · PWA · Vercel

## Cosa fa

| Schermata | |
|---|---|
| **Lista** | Lista attiva divisa in URGENTE / ENTRO (una sezione per data) / NON URGENTE, filtro per categoria, tocco su una voce per modificare quantità, unità, nota, urgenza o toglierla. Bottone **Genera messaggio** → anteprima → **Copia** / **Invia su WhatsApp**. |
| **Aggiungi** | Griglia del catalogo (emoji + nome, i più richiesti in alto). **Tocco = +1**, **tieni premuto** = quantità/unità/nota. In alto scegli l'urgenza con cui aggiungi. Ricerca testuale; se l'articolo non c'è, «Crea …» lo aggiunge alla lista *e* al catalogo. «✏️ Modifica» per correggere o eliminare gli articoli del catalogo. |
| **Spesa** | Per chi compra: si spunta «preso». **Chiudi spesa** sposta le voci prese nello storico; le altre restano in lista. |
| **Storico** | Spese chiuse (con chi ha chiesto cosa) e statistiche: più richiesti, più comprati, articoli aggiunti al catalogo. |
| **Altro** | Cambia nome, installa l'app, blocca il telefono. |

**Niente doppioni:** se un articolo è già in lista, la nuova richiesta somma la quantità
(se l'unità è diversa la aggiunge in nota, es. «+ 1 cartone»), unisce le note senza ripetizioni,
alza l'urgenza alla più alta (urgente > data più vicina > non urgente) e aggiunge il nome di chi l'ha chiesta.
Su Supabase questo avviene in un'unica funzione SQL (`add_item`) quindi è corretto anche se due persone
aggiungono la stessa cosa nello stesso momento.

### Messaggio WhatsApp

```
🛒 *LISTA SPESA – mar 8/12*

🔴 *URGENTE*
🥛 Latte
🥬 Lattuga x2
🧀 Mozzarelle x2

🟡 *ENTRO MERCOLEDÌ*
🍗 Nuggets – 2 cartoni
🍟 Patatine x4
🫑 Peperoni 1kg
🍕 Pizze x35 _(compleanno)_

⚪ *NON URGENTE*
🧀 Scaglie di grana
🧻 Pellicola x2
🍽️ Piattini crepes

_Aggiunto da: Anto, Sara, Mary_
```

- Gruppi: URGENTE → un gruppo per data in ordine cronologico → NON URGENTE; i gruppi vuoti non compaiono.
  Dentro ogni gruppo: categoria (cucina, bar, pulizia) e poi nome. La categoria non compare nel testo.
- Date: «ENTRO OGGI», nome del giorno se entro 6 giorni («ENTRO MERCOLEDÌ»), altrimenti «ENTRO MER 16/12».
- Quantità: `x2` per i pezzi (1 pezzo → solo il nome), `1kg` / `2L`, `– 2 cartoni` per le altre unità.
- Le voci già spuntate in Modalità spesa non finiscono nel messaggio.
- «Invia su WhatsApp» usa la condivisione del telefono (`navigator.share`), altrimenti `https://wa.me/?text=…`.
- I nomi nel piè di pagina seguono l'ordine dello staff; Antonio diventa «Anto» (vedi `SHORT_NAMES` in `src/lib/constants.ts`).

## Accesso: nome + PIN

- Al primo avvio si sceglie il proprio nome (salvato in `localStorage`, si cambia da *Altro*).
- Poi si inserisce il **PIN del locale**. Il PIN sta **solo** nella variabile d'ambiente `APP_PIN` del server,
  non nel codice del sito: il telefono fa un login anonimo su Supabase, la funzione `/api/unlock`
  controlla il PIN e registra il telefono nella tabella `devices`. Le regole RLS del database
  aprono i dati solo ai telefoni registrati. Una volta inserito, il PIN non viene più chiesto su quel telefono.
- **Cambiare il PIN:** cambia `APP_PIN` su Vercel e fai *Redeploy*. I telefoni già abilitati restano abilitati;
  per buttarli fuori tutti: `delete from devices;` nello SQL Editor di Supabase.
- Usa un PIN di almeno 6 cifre: la funzione rallenta i tentativi sbagliati ma non li blocca.

## Setup

### 1. Supabase
1. Crea un progetto su [supabase.com](https://supabase.com) (piano gratuito va benissimo, regione EU).
2. **SQL Editor** → incolla ed esegui, in ordine:
   - `supabase/migrations/0001_init.sql` (tabelle, regole di accesso, funzioni, realtime)
   - `supabase/migrations/0002_seed.sql` (catalogo iniziale, 90 articoli)
3. **Authentication → Sign In / Providers** → attiva **Allow anonymous sign-ins**.
4. **Project Settings → API**: copia *Project URL*, chiave *anon/publishable* e chiave *service_role/secret*.

### 2. Vercel
1. Importa il repository su [vercel.com](https://vercel.com) (framework: Vite, rilevato da `vercel.json`).
2. **Settings → Environment Variables**:

   | Nome | Valore |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_ANON_KEY` | chiave anon/publishable |
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | chiave service_role (segreta, **mai** con prefisso `VITE_`) |
   | `APP_PIN` | il PIN del locale |
3. Deploy. Apri il link dal telefono → menu → «Aggiungi a schermata Home».

### Sviluppo in locale
```bash
npm install
cp .env.example .env.local   # compila i valori (o lascia vuoto per la modalità demo)
npm run dev                  # anche /api/unlock funziona in locale
npm test                     # logica + schema SQL (su Postgres in WASM)
npm run build
```
**Modalità demo:** senza variabili Supabase l'app parte comunque, con i dati salvati solo
sul dispositivo (PIN `1234`, cambiabile con `VITE_DEMO_PIN`). Utile per provarla al volo.

## Struttura
```
api/unlock.ts                 verifica PIN (Vercel Function)
supabase/migrations/          schema, RLS, funzioni add_item / close_trip, catalogo iniziale
src/lib/logic.ts              fusione doppioni, raggruppamento, messaggio WhatsApp
src/lib/seed.ts               catalogo iniziale (da cui si genera 0002_seed.sql)
src/lib/supabaseStore.ts      dati su Supabase + realtime
src/lib/demoStore.ts          dati in locale (modalità demo)
src/screens/                  Lista, Aggiungi, Spesa, Storico, Impostazioni
tests/                        test della logica e dello schema SQL
```

Per modificare il catalogo iniziale: modifica `src/lib/seed.ts` e rigenera l'SQL con
`node scripts/gen-seed-sql.ts`. Gli articoli si possono comunque aggiungere/modificare direttamente dall'app.
