import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { mergeIntoExisting, normName, normalizeUrgency } from './logic'
import type { Op, State } from './ops'
import { UserError, store } from './store'
import type { AddInput, BirthdayOrder, CatalogItem, CatalogPatch, ItemPatch, ListItem } from './types'

interface Toast { id: number; text: string; action?: { label: string; run: () => void } }

interface Data {
  me: string
  catalog: CatalogItem[]
  active: ListItem[]
  birthdays: BirthdayOrder[]
  loaded: boolean
  online: boolean
  /** numero di versione dei dati: lo storico lo usa per ricaricarsi */
  version: number
  addItem(i: Omit<AddInput, 'added_by'>): Promise<boolean>
  updateItem(id: string, p: ItemPatch): Promise<void>
  deleteItem(id: string): Promise<void>
  clearList(): Promise<boolean>
  setTaken(id: string, taken: boolean): Promise<void>
  closeTrip(): Promise<boolean>
  updateCatalog(id: string, p: CatalogPatch): Promise<boolean>
  deleteCatalog(id: string): Promise<void>
  saveBirthday(o: Omit<BirthdayOrder, 'added_at' | 'added_by'>): Promise<boolean>
  toast: Toast | null
  showToast(text: string, action?: Toast['action']): void
}

const Ctx = createContext<Data | null>(null)
export const useData = () => useContext(Ctx)!

export function DataProvider({ me, children }: { me: string; children: ReactNode }) {
  const [state, setState] = useState<State | null>(null)
  const [online, setOnline] = useState(true)
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  /** operazioni in corso: finché ce ne sono, i controlli periodici non sovrascrivono le modifiche appena fatte */
  const pending = useRef(0)

  const showToast = useCallback((text: string, action?: Toast['action']) => {
    window.clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), text, action })
    toastTimer.current = window.setTimeout(() => setToast(null), action ? 4000 : 2500)
  }, [])

  /** Accetta solo stati più recenti di quello che abbiamo. */
  const accept = useCallback((s: State, force = false) => {
    setState((cur) => (force || !cur || s.rev >= cur.rev ? s : cur))
  }, [])

  useEffect(() => store.subscribe((s) => pending.current === 0 && accept(s), setOnline), [accept])

  /** Modifica ottimistica locale + invio al server. */
  const run = useCallback(
    async (op: Op, optimistic?: (s: State) => State): Promise<boolean> => {
      if (optimistic) setState((cur) => (cur ? optimistic(cur) : cur))
      pending.current++
      try {
        const s = await store.apply(op)
        pending.current--
        accept(s)
        return true
      } catch (e) {
        pending.current--
        showToast(e instanceof UserError ? e.message : 'Connessione assente: modifica non salvata')
        store.loadState().then((s) => accept(s, true)).catch(() => {})
        return false
      }
    },
    [accept, showToast],
  )

  const value = useMemo<Data>(() => {
    const items = state?.items ?? []
    const patchItem = (id: string, f: (i: ListItem) => ListItem) => (s: State) => ({ ...s, items: s.items.map((x) => (x.id === id ? f(x) : x)) })
    return {
      me, toast, showToast, online,
      catalog: state?.catalog ?? [],
      active: items,
      birthdays: state?.birthdays ?? [],
      loaded: !!state,
      version: state?.rev ?? 0,

      addItem: (i) => {
        const input: AddInput = { ...i, added_by: me }
        const now = new Date().toISOString()
        return run({ type: 'add', input }, (s) => {
          const idx = s.items.findIndex((x) => normName(x.name) === normName(i.name))
          if (idx >= 0) return { ...s, items: s.items.map((x, k) => (k === idx ? mergeIntoExisting(x, input, now) : x)) }
          const cat = s.catalog.find((c) => normName(c.name) === normName(i.name))
          return {
            ...s,
            items: [...s.items, {
              id: `tmp-${now}`, catalog_id: cat?.id ?? null, name: cat?.name ?? i.name.trim(), emoji: cat?.emoji ?? i.emoji ?? '🛒',
              category: cat?.category ?? i.category ?? 'cucina', qty: i.qty, unit: i.unit ?? cat?.default_unit ?? 'pz',
              note: i.note?.trim() || null, ...normalizeUrgency(i), added_by: [me], status: 'active', taken: false,
              taken_by: null, taken_at: null, trip_id: null, created_at: now, updated_at: now,
            }],
          }
        })
      },
      updateItem: async (id, p) => { await run({ type: 'update', id, patch: p }, patchItem(id, (x) => ({ ...x, ...p }))) },
      deleteItem: async (id) => { await run({ type: 'delete', id }, (s) => ({ ...s, items: s.items.filter((x) => x.id !== id) })) },
      clearList: () => run({ type: 'clear' }, (s) => ({ ...s, items: [] })),
      setTaken: async (id, taken) => { await run({ type: 'taken', id, taken, by: me }, patchItem(id, (x) => ({ ...x, taken, taken_by: taken ? me : null }))) },
      closeTrip: () => run({ type: 'closeTrip', by: me }),
      updateCatalog: (id, p) => run({ type: 'catalogUpdate', id, patch: p }),
      deleteCatalog: async (id) => { await run({ type: 'catalogDelete', id }) },
      saveBirthday: (o) => run({ type: 'birthday', order: { ...o, added_by: me } }),
    }
  }, [me, state, toast, showToast, online, run])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
