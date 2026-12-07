import { CATEGORY_ORDER, STAFF, UNIT_SINGULAR, shortName } from './constants'
import { dueLabel, shortDate } from './dates'
import type { AddInput, ListItem, Unit, Urgency } from './types'

export const normName = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it')

export function capitalize(s: string): string {
  const t = s.trim().replace(/\s+/g, ' ')
  // "'nduja" → "'Nduja"
  const i = t.search(/\p{L}/u)
  return i < 0 ? t : t.slice(0, i) + t[i].toLocaleUpperCase('it') + t.slice(i + 1)
}

/** Più basso = più urgente. Le date si confrontano tra loro (prima = più urgente). */
export function urgencyKey(u: Urgency, due: string | null): string {
  if (u === 'urgent') return '0'
  if (u === 'date' && due) return `1-${due}`
  return '2'
}

/** Restituisce l'urgenza più alta tra le due. */
export function higherUrgency(
  a: { urgency: Urgency; due_date: string | null },
  b: { urgency: Urgency; due_date: string | null },
): { urgency: Urgency; due_date: string | null } {
  const ka = urgencyKey(a.urgency, a.due_date)
  const kb = urgencyKey(b.urgency, b.due_date)
  const w = kb < ka ? b : a
  return { urgency: w.urgency, due_date: w.urgency === 'date' ? w.due_date : null }
}

/** Unisce due note senza ripetizioni ("poco maturi" + "scadenza lunga" → "poco maturi, scadenza lunga"). */
export function mergeNotes(a: string | null | undefined, b: string | null | undefined): string | null {
  const parts: string[] = []
  for (const n of [a, b]) {
    for (const p of (n ?? '').split(',')) {
      const t = p.trim()
      if (t && !parts.some((x) => x.toLocaleLowerCase('it') === t.toLocaleLowerCase('it'))) parts.push(t)
    }
  }
  return parts.length ? parts.join(', ') : null
}

export function formatNumber(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',')
}

/** Quantità leggibile in app: "x2", "1,5 kg", "2 cartoni". */
export function qtyLabel(qty: number | null, unit: Unit): string {
  if (qty == null) return ''
  if (unit === 'pz') return `x${formatNumber(qty)}`
  if (unit === 'kg' || unit === 'L') return `${formatNumber(qty)} ${unit}`
  return `${formatNumber(qty)} ${qty === 1 ? UNIT_SINGULAR[unit] : unit}`
}

/**
 * Applica una nuova richiesta a una voce già in lista:
 * somma le quantità, unisce le note, alza l'urgenza, aggiunge chi l'ha chiesta.
 * Usata dal server (src/lib/ops.ts) e, per la risposta immediata, dal telefono.
 */
export function mergeIntoExisting(item: ListItem, input: AddInput, nowIso: string): ListItem {
  let qty = item.qty
  let unit = item.unit
  let note = item.note
  const inUnit = input.unit ?? item.unit
  if (input.qty != null) {
    if (qty == null) {
      qty = input.qty
      unit = inUnit
    } else if (inUnit === unit) {
      qty = qty + input.qty
    } else {
      // unità diverse: non si possono sommare, la richiesta finisce nella nota
      note = mergeNotes(note, `+ ${qtyLabel(input.qty, inUnit)}`)
    }
  }
  note = mergeNotes(note, input.note)
  const urg = higherUrgency(item, normalizeUrgency(input))
  const added_by = item.added_by.includes(input.added_by) ? item.added_by : [...item.added_by, input.added_by]
  return { ...item, qty, unit, note, ...urg, added_by, taken: false, taken_by: null, taken_at: null, updated_at: nowIso }
}

export function normalizeUrgency(i: { urgency: Urgency; due_date?: string | null }) {
  if (i.urgency === 'date' && i.due_date) return { urgency: 'date' as const, due_date: i.due_date }
  if (i.urgency === 'urgent') return { urgency: 'urgent' as const, due_date: null }
  return { urgency: 'normal' as const, due_date: null }
}

// ───────────────────────── Raggruppamento ─────────────────────────

export interface UrgencyGroup {
  key: string
  kind: Urgency
  due_date: string | null
  items: ListItem[]
}

export function compareItems(a: ListItem, b: ListItem): number {
  return CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] || a.name.localeCompare(b.name, 'it', { sensitivity: 'base' })
}

/** URGENTE → una sezione per ogni data (in ordine) → NON URGENTE. Nessun gruppo vuoto. */
export function groupByUrgency(items: ListItem[]): UrgencyGroup[] {
  const map = new Map<string, UrgencyGroup>()
  for (const it of items) {
    const u = normalizeUrgency(it)
    const key = urgencyKey(u.urgency, u.due_date)
    let g = map.get(key)
    if (!g) map.set(key, (g = { key, kind: u.urgency, due_date: u.due_date, items: [] }))
    g.items.push(it)
  }
  const groups = [...map.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  for (const g of groups) g.items.sort(compareItems)
  return groups
}

export function groupTitle(g: UrgencyGroup, today: Date = new Date()): string {
  if (g.kind === 'urgent') return 'Urgente'
  if (g.kind === 'date' && g.due_date) return `Entro ${dueLabel(g.due_date, today)}`
  return 'Non urgente'
}

export const GROUP_DOT: Record<Urgency, string> = { urgent: '🔴', date: '🟡', normal: '⚪' }

// ───────────────────────── Messaggio WhatsApp ─────────────────────────

/** Quantità nel formato del messaggio: "x2", "1kg", "– 2 cartoni". */
export function waQty(qty: number | null, unit: Unit): string {
  if (qty == null) return ''
  if (unit === 'pz') return qty === 1 ? '' : ` x${formatNumber(qty)}`
  if (unit === 'kg' || unit === 'L') return ` ${formatNumber(qty)}${unit}`
  return ` – ${formatNumber(qty)} ${qty === 1 ? UNIT_SINGULAR[unit] : unit}`
}

export function waLine(it: ListItem): string {
  const note = it.note?.trim() ? ` _(${it.note.trim()})_` : ''
  return `${it.emoji} ${it.name}${waQty(it.qty, it.unit)}${note}`
}

export function buildWhatsAppMessage(items: ListItem[], today: Date = new Date()): string {
  const groups = groupByUrgency(items)
  const out: string[] = [`🛒 *LISTA SPESA – ${shortDate(today)}*`]
  for (const g of groups) {
    out.push('', `${GROUP_DOT[g.kind]} *${groupTitle(g, today).toLocaleUpperCase('it')}*`)
    for (const it of g.items) out.push(waLine(it))
  }
  const names = new Set(items.flatMap((i) => i.added_by))
  if (names.size) {
    const order = (n: string) => {
      const i = (STAFF as readonly string[]).indexOf(n)
      return i < 0 ? 99 : i
    }
    const sorted = [...names].sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'it'))
    out.push('', `_Aggiunto da: ${sorted.map(shortName).join(', ')}_`)
  }
  return out.join('\n')
}

export function whatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
