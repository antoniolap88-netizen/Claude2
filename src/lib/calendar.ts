// Lettura del calendario condiviso (iCal .ics): feste di compleanno con
// bambini / celiaci / intolleranti ricavati dal testo dell'evento.
// Usato dal server (netlify/functions/api.ts).

export interface CalendarEvent {
  uid: string
  date: string // YYYY-MM-DD (ora di Roma)
  time: string | null // HH:MM
  title: string
  description: string
  isBirthday: boolean
  kids: number | null
  celiac: number | null
  lactose: number | null
}

const TZ = 'Europe/Rome'

// ───────────────────────── Parser iCal ─────────────────────────

const unescape = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')

interface RawEvent { [k: string]: { value: string; params: Record<string, string> } }

export function parseICS(text: string): RawEvent[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n') // unfold
  const out: RawEvent[] = []
  let cur: RawEvent | null = null
  let depth = 0
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; depth = 0; continue }
    if (!cur) continue
    if (line.startsWith('BEGIN:')) { depth++; continue } // es. VALARM
    if (line.startsWith('END:') && depth > 0) { depth--; continue }
    if (line === 'END:VEVENT') { out.push(cur); cur = null; continue }
    if (depth > 0) continue
    const i = line.indexOf(':')
    if (i < 0) continue
    const [name, ...params] = line.slice(0, i).split(';')
    const p: Record<string, string> = {}
    for (const kv of params) {
      const [k, v] = kv.split('=')
      p[k.toUpperCase()] = (v ?? '').replace(/^"|"$/g, '')
    }
    cur[name.toUpperCase()] = { value: line.slice(i + 1), params: p }
  }
  return out
}

/** DTSTART → data e ora locali di Roma. */
export function eventStart(dt: { value: string; params: Record<string, string> }): { date: string; time: string | null } {
  const v = dt.value.trim()
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/)
  if (!m) return { date: v.slice(0, 10), time: null }
  const [, y, mo, d, hh, mm, , z] = m
  if (!hh) return { date: `${y}-${mo}-${d}`, time: null }
  if (!z) return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}` } // ora locale o con TZID (assunto Roma)
  const utc = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mm))
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(utc)
  const g = (t: string) => parts.find((x) => x.type === t)!.value
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` }
}

// ───────────────────────── Lettura del testo ─────────────────────────

const NUM_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
}
const N = String.raw`(\d+|un[oa]?|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)`
const toNum = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM_WORDS[s.toLowerCase()])

/** Cerca "<n> parola" o "parola: <n>". `bare` = valore se la parola c'è ma senza numero. */
function findCount(text: string, word: string, bare: number | null = null): number | null {
  const before = new RegExp(String.raw`(?:^|[^\p{L}\d])${N}\s+(?:\p{L}+\s+)?${word}`, 'iu')
  const after = new RegExp(String.raw`${word}\p{L}*\s*[:=\-–]?\s*(\d+)`, 'iu')
  const m = text.match(before) ?? text.match(after)
  if (m) return toNum(m[1])
  return new RegExp(word, 'iu').test(text) ? bare : null
}

export function readCounts(text: string) {
  const t = text.replace(/\s+/g, ' ')
  // "x15" (es. "Comply Bianca x15") oppure "15 bambini", "bambini: 15"…
  const xn = t.match(/(?:^|[\s(])x\s?(\d{1,3})(?![\d\p{L}])/iu)
  const kids = xn ? Number(xn[1]) : findCount(t, String.raw`(?:bambin[ie]|bimb[ie]|ragazz[ie]|invitat[ie]|partecipant[ie]|pax)`)
  const celiac = findCount(t, String.raw`(?:celiac[oaie]|senza glutine|gluten free)`, 1)
  // "intollerante" da solo conta come intollerante (la pizza speciale è senza glutine e senza lattosio)
  const lactose = findCount(t, String.raw`(?:intolleran\p{L}*(?:\s+(?:al\s+)?lattosio)?|senza lattosio|lattosio)`, 1)
  return { kids, celiac, lactose }
}

// "Comply" è l'abbreviazione usata nel calendario del Bowling Lucca
const BIRTHDAY_RE = /compleann|\bcomply\b|festa|party|b-?day/i

export function toEvents(ics: string, from: string, to: string): CalendarEvent[] {
  return parseICS(ics)
    .filter((e) => e.DTSTART && e.STATUS?.value !== 'CANCELLED')
    .map((e) => {
      const { date, time } = eventStart(e.DTSTART)
      const title = unescape(e.SUMMARY?.value ?? '').trim()
      const description = unescape(e.DESCRIPTION?.value ?? '').trim()
      const text = `${title}\n${description}`
      return {
        uid: `${e.UID?.value ?? title}@${date}`,
        date, time, title, description,
        isBirthday: BIRTHDAY_RE.test(text),
        ...readCounts(text),
      }
    })
    .filter((e) => e.date >= from && e.date <= to)
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
}

export function romeToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}
export function plusDays(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
