# 🎳 Spesa Bowling Lucca

PWA per la lista della spesa condivisa dello staff del Bowling Lucca.
Tutti aggiungono da telefono a fine turno, la lista è unica e aggiornata in tempo reale,
e chi fa la spesa genera un messaggio WhatsApp già ordinato per urgenza.

**Stack:** React + Vite + TypeScript · Tailwind · PWA · **Netlify** (sito + funzione `/api` + dati in Netlify Blobs).
Un solo servizio: nessun database esterno, nessuna chiave da gestire.

## Cosa fa

| Schermata | |
|---|---|
| **Lista** | Lista attiva divisa in URGENTE / ENTRO (una sezione per data) / NON URGENTE, filtro per categoria, tocco su una voce per modificare quantità, unità, nota, urgenza o toglierla. Bottone **Genera messaggio** → anteprima → **Copia** / **Invia su WhatsApp**. |
| **Aggiungi** | Griglia del catalogo (emoji + nome, i più richiesti in alto). **Tocco = +1**, **tieni premuto** = quantità/unità/nota. In alto scegli l'urgenza con cui aggiungi. Ricerca testuale; se l'articolo non c'è, «Crea …» lo aggiunge alla lista *e* al catalogo. «✏️ Modifica» per correggere o eliminare gli articoli del catalogo. |
| **Spesa** | Per chi compra: si spunta «preso». **Chiudi spesa** sposta le voci prese nello storico; le altre restano in lista. |
| **🎂 Compleanni** | Dalla Lista (chip «Compleanni» o banner della prossima festa) o da Aggiungi. Legge le feste dal calendario condiviso, ricava bambini / celiaci / intolleranti al lattosio dal testo dell'evento e calcola le pizze. Un tocco le mette in lista. |
| **Storico** | Spese chiuse (con chi ha chiesto cosa) e statistiche: più richiesti, più comprati, articoli aggiunti al catalogo. |
| **Altro** | Cambia nome, installa l'app, blocca il telefono. |

**Niente doppioni:** se un articolo è già in lista, la nuova richiesta somma la quantità
(se l'unità è diversa la aggiunge in nota, es. «+ 1 cartone»), unisce le note senza ripetizioni,
alza l'urgenza alla più alta (urgente > data più vicina > non urgente) e aggiunge il nome di chi l'ha chiesta.
Tutte le modifiche passano dal server con scritture condizionate: se due persone aggiungono
la stessa cosa nello stesso momento, nessuna richiesta va persa.

**Aggiornamento in tempo reale:** mentre l'app è aperta ogni telefono controlla le novità ogni 4 secondi
(e subito quando si riapre l'app). Quando non cambia niente il controllo costa pochissimo.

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

## 🎂 Compleanni e pizze

- **Calcolo:** pizze normali = bambini senza intolleranze ÷ 2 (per eccesso);
  *Pizze senza glutine/lattosio* = 1 per ogni bambino celiaco o intollerante al lattosio.
  Entrambi i rapporti si cambiano da «⚙️ Regole» (salvati sul telefono). Tutti i numeri sono modificabili prima di aggiungere.
  Esempio: 20 bambini di cui 2 celiaci e 1 intollerante → 9 pizze + 3 senza glutine/lattosio.
- **In lista:** «Entro» il giorno prima della festa (modificabile), con nota «compleanno sab 12/12».
  Più feste vicine si sommano da sole (es. *Pizze x16 _(compleanno sab 12/12, compleanno dom 13/12)_*).
  L'app ricorda quali feste sono già in lista, così non si aggiungono due volte per sbaglio.
- **Feste fuori calendario:** «＋ Festa non in calendario» e si inseriscono i numeri a mano.

### Collegare il calendario condiviso
L'app legge il calendario dal suo **link iCal (.ics)**, senza login:
- **Google Calendar:** Impostazioni → (il calendario) → *Integra calendario* → **Indirizzo segreto in formato iCal**.
- **iCloud:** condividi il calendario come *Calendario pubblico* e copia il link `webcal://…`.
- **Outlook:** Impostazioni → Calendari condivisi → *Pubblica un calendario* → link ICS.

**Calendario creato da un'altra persona** (non vedi l'"Indirizzo segreto"): usa lo script
`scripts/calendario-google.gs`, che legge il calendario con il *tuo* account Google:
1. Vai su [script.google.com](https://script.google.com) → **Nuovo progetto**, cancella il contenuto e incolla lo script.
2. In alto nello script controlla `CALENDAR_ID` e cambia `KEY` con una parola segreta lunga.
3. **Esegui il deployment → Nuovo deployment** → tipo **App web** → *Esegui come:* **Me** →
   *Chi ha accesso:* **Chiunque** → **Esegui il deployment** e autorizza l'accesso al calendario.
4. Copia l'URL dell'app web e aggiungi in fondo `?key=LA-TUA-PAROLA`: quello è il link da usare.

Metti il link nella variabile `CALENDAR_ICS_URL` su Netlify. Il link resta sul server e le feste
arrivano solo ai telefoni sbloccati col PIN (le descrizioni contengono dati sulla salute dei bambini).

Per essere letto bene, l'evento deve contenere nel titolo «Comply», «compleanno» o «festa» e nel titolo o nella
descrizione i numeri, scritti come viene: `Comply Bianca x15 (1 CELIACO)`, `20 bambini`, `bambini: 20`, `18 bimbi`, `25 invitati`,
`2 celiaci`, `una celiaca`, `1 intollerante al lattosio`, `senza lattosio: 2`.
Se un numero manca, l'app lo segnala e si inserisce a mano.

## Accesso: nome + PIN

- Al primo avvio si sceglie il proprio nome (salvato sul telefono, si cambia da *Altro*).
- Poi si inserisce il **PIN del locale**, che sta **solo** nella variabile `APP_PIN` del server, non nel codice del sito.
  Il server rilascia al telefono un "pass" firmato e da quel momento il PIN non viene più chiesto.
  Senza pass il server non mostra né accetta niente.
- **Cambiare il PIN:** cambia `APP_PIN` su Netlify e rifai il deploy. **Tutti** i telefoni dovranno reinserirlo
  (utile anche se qualcuno lascia lo staff).
- Usa un PIN di almeno 6 cifre: i tentativi sbagliati vengono rallentati ma non bloccati.

## Messa online (Netlify)

1. Crea un account gratuito su [netlify.com](https://netlify.com) (anche con il login GitHub).
2. **Add new site → Import an existing project → GitHub** → scegli il repository `Claude2`
   (e il branch con l'app, se non è ancora su `main`). Le impostazioni di build sono già in `netlify.toml`.
3. **Site configuration → Environment variables**:

   | Nome | Valore |
   |---|---|
   | `APP_PIN` | il PIN del locale (obbligatorio) |
   | `CALENDAR_ICS_URL` | link iCal del calendario delle feste (facoltativo) |
4. **Deploys → Trigger deploy**. Apri il link dal telefono → menu → «Aggiungi a schermata Home».

I dati (lista, catalogo, storico) stanno in **Netlify Blobs**, incluso in Netlify e attivo da solo:
non c'è niente da creare. Al primo avvio il catalogo viene riempito con i 90 articoli iniziali.

### Sviluppo in locale
```bash
npm install
npm run dev      # app + API; PIN 1234, dati in .data/dev-db.json
npm test         # logica, API (anche aggiunte contemporanee), lettura del calendario
npm run build
```
Per provare in locale con il calendario: crea `.env.local` con `CALENDAR_ICS_URL=…` (vedi `.env.example`).

## Struttura
```
netlify/functions/api.ts      funzione Netlify: tutte le chiamate /api/*
server/api.ts                 PIN, lettura/scrittura dati, calendario
server/kv.ts                  archivio (Netlify Blobs; in sviluppo memoria/file) con scritture atomiche
src/lib/ops.ts                operazioni sui dati (aggiungi, fondi, spunta, chiudi spesa…) + validazione
src/lib/logic.ts              fusione doppioni, raggruppamento, messaggio WhatsApp
src/lib/calendar.ts           lettura del calendario .ics e dei numeri delle feste
src/lib/birthday.ts           calcolo delle pizze
src/lib/seed.ts               catalogo iniziale
src/lib/store.ts              collegamento al server + aggiornamento periodico
src/screens/                  Lista, Aggiungi, Spesa, Storico, Impostazioni
tests/                        test
```

Il catalogo iniziale è in `src/lib/seed.ts` e viene usato solo al primo avvio;
dopo, gli articoli si aggiungono e si modificano direttamente dall'app.
