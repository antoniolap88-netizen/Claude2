// Modalità demo: dati salvati solo su questo dispositivo (localStorage).
// Le schede aperte nello stesso browser si aggiornano a vicenda (BroadcastChannel).
import { mergeIntoExisting, normName, normalizeUrgency } from './logic'
import { SEED } from './seed'
import type { Store } from './store'
import { UserError } from './store'
import type { BirthdayOrder, CatalogItem, ListItem, Trip } from './types'

interface DB { catalog: CatalogItem[]; items: ListItem[]; trips: Trip[]; birthdays?: BirthdayOrder[] }
const KEY = 'spesa-demo-db'
const UNLOCK_KEY = 'spesa-demo-unlocked'

const uid = () => crypto.randomUUID()

function seedDB(): DB {
  const now = new Date().toISOString()
  return {
    catalog: SEED.map((s) => ({ id: uid(), name: s.name, emoji: s.emoji, category: s.category, default_unit: s.unit, use_count: 0, created_by: null, created_at: now })),
    items: [],
    trips: [],
  }
}

export function createDemoStore(pin: string): Store {
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('spesa-demo') : null
  const listeners = new Set<() => void>()

  const read = (): DB => {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as DB
    const db = seedDB()
    localStorage.setItem(KEY, JSON.stringify(db))
    return db
  }
  const write = (db: DB) => {
    localStorage.setItem(KEY, JSON.stringify(db))
    bc?.postMessage('change')
    queueMicrotask(() => listeners.forEach((l) => l()))
  }
  const mutate = async (fn: (db: DB) => void) => {
    const db = read()
    fn(db)
    write(db)
  }

  bc?.addEventListener('message', () => listeners.forEach((l) => l()))

  return {
    mode: 'demo',
    async isUnlocked() { return localStorage.getItem(UNLOCK_KEY) === '1' },
    async unlock(p) {
      if (p.trim() !== pin) throw new UserError('PIN errato')
      localStorage.setItem(UNLOCK_KEY, '1')
    },
    async lock() { localStorage.removeItem(UNLOCK_KEY) },

    async loadCatalog() { return read().catalog },
    async loadActive() { return read().items.filter((i) => i.status === 'active') },
    async loadHistory() {
      const db = read()
      return { trips: [...db.trips].sort((a, b) => b.closed_at.localeCompare(a.closed_at)), items: db.items.filter((i) => i.status === 'bought') }
    },

    addItem: (input) =>
      mutate((db) => {
        const now = new Date().toISOString()
        const name = input.name.trim().replace(/\s+/g, ' ')
        if (!name) throw new UserError('Nome vuoto')
        let cat = db.catalog.find((c) => normName(c.name) === normName(name))
        if (!cat) {
          cat = { id: uid(), name, emoji: input.emoji ?? '🛒', category: input.category ?? 'cucina', default_unit: input.unit ?? 'pz', use_count: 0, created_by: input.added_by, created_at: now }
          db.catalog.push(cat)
        }
        cat.use_count++
        const idx = db.items.findIndex((i) => i.status === 'active' && normName(i.name) === normName(name))
        if (idx >= 0) {
          db.items[idx] = mergeIntoExisting(db.items[idx], input, now)
        } else {
          db.items.push({
            id: uid(), catalog_id: cat.id, name: cat.name, emoji: cat.emoji, category: cat.category,
            qty: input.qty, unit: input.unit ?? cat.default_unit, note: input.note?.trim() || null,
            ...normalizeUrgency(input), added_by: [input.added_by], status: 'active',
            taken: false, taken_by: null, taken_at: null, trip_id: null, created_at: now, updated_at: now,
          })
        }
      }),

    updateItem: (id, patch) =>
      mutate((db) => {
        const it = db.items.find((i) => i.id === id)
        if (!it) return
        Object.assign(it, patch, { updated_at: new Date().toISOString() })
        Object.assign(it, normalizeUrgency(it))
      }),

    deleteItem: (id) => mutate((db) => { db.items = db.items.filter((i) => i.id !== id) }),

    setTaken: (id, taken, by) =>
      mutate((db) => {
        const it = db.items.find((i) => i.id === id)
        if (it) Object.assign(it, { taken, taken_by: taken ? by : null, taken_at: taken ? new Date().toISOString() : null })
      }),

    closeTrip: (by) =>
      mutate((db) => {
        const taken = db.items.filter((i) => i.status === 'active' && i.taken)
        if (!taken.length) throw new UserError('Nessuna voce spuntata')
        const trip: Trip = { id: uid(), closed_at: new Date().toISOString(), closed_by: by, item_count: taken.length }
        db.trips.push(trip)
        for (const t of taken) Object.assign(t, { status: 'bought', trip_id: trip.id })
      }),

    updateCatalog: (id, patch) =>
      mutate((db) => {
        if (patch.name && db.catalog.some((c) => c.id !== id && normName(c.name) === normName(patch.name!)))
          throw new UserError('Esiste già un articolo con questo nome')
        const c = db.catalog.find((x) => x.id === id)
        if (c) Object.assign(c, patch)
        const { default_unit: _u, ...forItems } = patch
        for (const it of db.items) if (it.catalog_id === id && it.status === 'active') Object.assign(it, forItems)
      }),

    deleteCatalog: (id) => mutate((db) => { db.catalog = db.catalog.filter((c) => c.id !== id) }),

    async loadCalendar() {
      throw new UserError('Il calendario condiviso funziona solo con Supabase configurato. Puoi inserire la festa a mano.')
    },
    async loadBirthdayOrders() { return read().birthdays ?? [] },
    saveBirthdayOrder: (o) =>
      mutate((db) => {
        db.birthdays = [...(db.birthdays ?? []).filter((b) => b.event_uid !== o.event_uid), { ...o, added_at: new Date().toISOString() }]
      }),

    subscribe(onChange, onStatus) {
      listeners.add(onChange)
      onStatus?.(true)
      return () => listeners.delete(onChange)
    },
  }
}
