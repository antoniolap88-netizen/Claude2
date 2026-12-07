export const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato']
export const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab']

const pad = (n: number) => String(n).padStart(2, '0')

/** Data locale come YYYY-MM-DD. */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  r.setDate(r.getDate() + n)
  return r
}

/** Giorni di calendario da `from` a `to` (date locali). */
export function dayDiff(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((b - a) / 86_400_000)
}

/** "mar 8/12" */
export function shortDate(d: Date): string {
  return `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`
}

/**
 * Etichetta di una scadenza rispetto a oggi:
 * oggi → "oggi", entro 6 giorni → nome del giorno ("mercoledì"),
 * altrimenti (o se già passata) → "mer 16/12".
 */
export function dueLabel(iso: string, today: Date = new Date()): string {
  const d = parseISODate(iso)
  const diff = dayDiff(today, d)
  if (diff === 0) return 'oggi'
  if (diff >= 1 && diff <= 6) return WEEKDAYS[d.getDay()]
  return shortDate(d)
}

/** "oggi 23:10", "ieri 18:02", "ven 5/12 21:40" */
export function whenLabel(isoTs: string, now: Date = new Date()): string {
  const d = new Date(isoTs)
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const diff = dayDiff(d, now)
  if (diff === 0) return `oggi ${hm}`
  if (diff === 1) return `ieri ${hm}`
  return `${shortDate(d)} ${hm}`
}
