// Operazioni sui dati, funzioni pure. Le esegue il server (server/api.ts) dentro
// una scrittura condizionata, quindi due telefoni che modificano insieme non si
// pestano i piedi.
import { capitalize, mergeIntoExisting, normName, normalizeUrgency } from './logic'
import { SEED } from './seed'
import { UNITS } from './constants'
import type { AddInput, BirthdayOrder, CatalogItem, CatalogPatch, Category, ItemPatch, ListItem, Trip, Unit, Urgency } from './types'

/** Stato "vivo": catalogo, lista attiva, feste già messe in lista. */
export interface State {
  rev: number
  catalog: CatalogItem[]
  items: ListItem[]
  birthdays: BirthdayOrder[]
}
/** Storico delle spese chiuse (separato: cresce nel tempo e non serve a ogni aggiornamento). */
export interface History {
  trips: Trip[]
  items: ListItem[]
}

export type Op =
  | { type: 'add'; input: AddInput }
  | { type: 'update'; id: string; patch: ItemPatch }
  | { type: 'delete'; id: string }
  | { type: 'clear' }
  | { type: 'taken'; id: string; taken: boolean; by: string }
  | { type: 'closeTrip'; by: string }
  | { type: 'catalogUpdate'; id: string; patch: CatalogPatch }
  | { type: 'catalogDelete'; id: string }
  | { type: 'birthday'; order: Omit<BirthdayOrder, 'added_at'> }

export class OpError extends Error {}

const uid = () => crypto.randomUUID()

export function seedState(): State {
  const now = new Date().toISOString()
  return {
    rev: 1,
    catalog: SEED.map((s) => ({ id: uid(), name: s.name, emoji: s.emoji, category: s.category, default_unit: s.unit, use_count: 0, created_by: null, created_at: now })),
    items: [],
    birthdays: [],
  }
}
export const emptyHistory = (): History => ({ trips: [], items: [] })

/**
 * Applica un'operazione allo stato (lo modifica). Per 'closeTrip' restituisce
 * la spesa chiusa e le voci da mettere nello storico.
 */
export function applyOp(s: State, op: Op, now = new Date().toISOString()): { trip?: Trip; closed?: ListItem[] } {
  switch (op.type) {
    case 'add': {
      const input = op.input
      const name = capitalize(input.name)
      if (!name) throw new OpError('Nome vuoto')
      let cat = s.catalog.find((c) => normName(c.name) === normName(name))
      if (!cat) {
        cat = { id: uid(), name, emoji: input.emoji || '🛒', category: input.category ?? 'cucina', default_unit: input.unit ?? 'pz', use_count: 0, created_by: input.added_by, created_at: now }
        s.catalog.push(cat)
      }
      cat.use_count++
      const idx = s.items.findIndex((i) => normName(i.name) === normName(name))
      if (idx >= 0) {
        s.items[idx] = mergeIntoExisting(s.items[idx], input, now)
      } else {
        s.items.push({
          id: uid(), catalog_id: cat.id, name: cat.name, emoji: cat.emoji, category: cat.category,
          qty: input.qty, unit: input.unit ?? cat.default_unit, note: input.note?.trim() || null,
          ...normalizeUrgency(input), added_by: [input.added_by], status: 'active',
          taken: false, taken_by: null, taken_at: null, trip_id: null, created_at: now, updated_at: now,
        })
      }
      return {}
    }
    case 'update': {
      const it = s.items.find((i) => i.id === op.id)
      if (!it) return {}
      Object.assign(it, op.patch, { updated_at: now })
      Object.assign(it, normalizeUrgency(it))
      return {}
    }
    case 'delete':
      s.items = s.items.filter((i) => i.id !== op.id)
      return {}
    case 'clear':
      s.items = []
      return {}
    case 'taken': {
      const it = s.items.find((i) => i.id === op.id)
      if (it) Object.assign(it, { taken: op.taken, taken_by: op.taken ? op.by : null, taken_at: op.taken ? now : null })
      return {}
    }
    case 'closeTrip': {
      const taken = s.items.filter((i) => i.taken)
      if (!taken.length) throw new OpError('Nessuna voce spuntata')
      const trip: Trip = { id: uid(), closed_at: now, closed_by: op.by, item_count: taken.length }
      s.items = s.items.filter((i) => !i.taken)
      return { trip, closed: taken.map((t) => ({ ...t, status: 'bought', trip_id: trip.id, updated_at: now })) }
    }
    case 'catalogUpdate': {
      const patch = { ...op.patch }
      if (patch.name !== undefined) {
        patch.name = capitalize(patch.name)
        if (!patch.name) throw new OpError('Nome vuoto')
        if (s.catalog.some((c) => c.id !== op.id && normName(c.name) === normName(patch.name!)))
          throw new OpError('Esiste già un articolo con questo nome')
      }
      const c = s.catalog.find((x) => x.id === op.id)
      if (!c) return {}
      Object.assign(c, patch)
      // riporta nome/emoji/categoria anche sulla voce in lista, se c'è
      const { default_unit: _u, ...forItems } = patch
      for (const it of s.items) if (it.catalog_id === op.id) Object.assign(it, forItems)
      return {}
    }
    case 'catalogDelete':
      s.catalog = s.catalog.filter((c) => c.id !== op.id)
      return {}
    case 'birthday': {
      // tiene solo le feste degli ultimi 60 giorni
      const limit = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10)
      s.birthdays = [
        ...s.birthdays.filter((b) => b.event_uid !== op.order.event_uid && b.event_date >= limit),
        { ...op.order, added_at: now },
      ]
      return {}
    }
  }
}

// ───────────────────────── Validazione (dati che arrivano dai telefoni) ─────────────────────────

const CATS: Category[] = ['cucina', 'bar', 'pulizia']
const URGS: Urgency[] = ['urgent', 'date', 'normal']
const str = (v: unknown, max: number): string => {
  if (typeof v !== 'string') throw new OpError('Dati non validi')
  return v.slice(0, max)
}
const optStr = (v: unknown, max: number) => (v == null ? null : str(v, max))
const num = (v: unknown): number | null => {
  if (v == null) return null
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 100_000) throw new OpError('Quantità non valida')
  return Math.round(v * 100) / 100
}
const oneOf = <T extends string>(v: unknown, list: T[], def?: T): T => {
  if (v == null && def) return def
  if (!list.includes(v as T)) throw new OpError('Dati non validi')
  return v as T
}
const date = (v: unknown): string | null => {
  if (v == null) return null
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new OpError('Data non valida')
  return v
}
const int = (v: unknown): number | null => (v == null ? null : Math.max(0, Math.min(10_000, Math.round(Number(v) || 0))))

/** Ricostruisce l'operazione tenendo solo campi validi. `me` = nome di chi la invia. */
export function validateOp(raw: unknown, me: string): Op {
  const o = (raw ?? {}) as Record<string, any>
  const by = str(me, 40)
  switch (o.type) {
    case 'add': {
      const i = o.input ?? {}
      return {
        type: 'add',
        input: {
          name: str(i.name, 60), emoji: optStr(i.emoji, 16) ?? undefined, category: i.category == null ? undefined : oneOf(i.category, CATS),
          qty: num(i.qty), unit: i.unit == null ? undefined : oneOf<Unit>(i.unit, UNITS), note: optStr(i.note, 200),
          urgency: oneOf(i.urgency, URGS, 'normal'), due_date: date(i.due_date), added_by: by,
        },
      }
    }
    case 'update': {
      const p = o.patch ?? {}
      const patch: ItemPatch = {}
      if ('qty' in p) patch.qty = num(p.qty)
      if ('unit' in p) patch.unit = oneOf<Unit>(p.unit, UNITS)
      if ('note' in p) patch.note = optStr(p.note, 200)?.trim() || null
      if ('urgency' in p) patch.urgency = oneOf(p.urgency, URGS)
      if ('due_date' in p) patch.due_date = date(p.due_date)
      if ('emoji' in p) patch.emoji = str(p.emoji, 16)
      return { type: 'update', id: str(o.id, 60), patch }
    }
    case 'delete':
    case 'catalogDelete':
      return { type: o.type, id: str(o.id, 60) }
    case 'taken':
      return { type: 'taken', id: str(o.id, 60), taken: !!o.taken, by }
    case 'closeTrip':
      return { type: 'closeTrip', by }
    case 'clear':
      return { type: 'clear' }
    case 'catalogUpdate': {
      const p = o.patch ?? {}
      const patch: CatalogPatch = {}
      if ('name' in p) patch.name = str(p.name, 60)
      if ('emoji' in p) patch.emoji = str(p.emoji, 16).trim() || '🛒'
      if ('category' in p) patch.category = oneOf(p.category, CATS)
      if ('default_unit' in p) patch.default_unit = oneOf<Unit>(p.default_unit, UNITS)
      return { type: 'catalogUpdate', id: str(o.id, 60), patch }
    }
    case 'birthday': {
      const b = o.order ?? {}
      return {
        type: 'birthday',
        order: {
          event_uid: str(b.event_uid, 300), event_date: date(b.event_date) ?? '1970-01-01', title: optStr(b.title, 120),
          kids: int(b.kids), special_kids: int(b.special_kids), pizzas: int(b.pizzas) ?? 0, special_pizzas: int(b.special_pizzas) ?? 0, added_by: by,
        },
      }
    }
    default:
      throw new OpError('Operazione sconosciuta')
  }
}
