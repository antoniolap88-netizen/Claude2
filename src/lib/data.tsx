import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { mergeIntoExisting, normName, normalizeUrgency } from './logic'
import { store } from './storeInstance'
import { UserError } from './store'
import type { AddInput, CatalogItem, CatalogPatch, ItemPatch, ListItem } from './types'

interface Toast { id: number; text: string; action?: { label: string; run: () => void } }

interface Data {
  me: string
  catalog: CatalogItem[]
  active: ListItem[]
  loaded: boolean
  online: boolean
  /** cambia a ogni modifica remota: lo storico lo usa per ricaricarsi */
  version: number
  addItem(i: Omit<AddInput, 'added_by'>): Promise<void>
  updateItem(id: string, p: ItemPatch): Promise<void>
  deleteItem(id: string): Promise<void>
  setTaken(id: string, taken: boolean): Promise<void>
  closeTrip(): Promise<boolean>
  updateCatalog(id: string, p: CatalogPatch): Promise<boolean>
  deleteCatalog(id: string): Promise<void>
  toast: Toast | null
  showToast(text: string, action?: Toast['action']): void
}

const Ctx = createContext<Data | null>(null)
export const useData = () => useContext(Ctx)!

export function DataProvider({ me, children }: { me: string; children: ReactNode }) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([])
  const [active, setActive] = useState<ListItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [online, setOnline] = useState(true)
  const [version, setVersion] = useState(0)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const toastTimer = useRef<number | undefined>(undefined)
  /** operazioni in corso: finché ce ne sono, non sovrascriviamo lo stato ottimistico */
  const pending = useRef(0)

  const showToast = useCallback((text: string, action?: Toast['action']) => {
    window.clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), text, action })
    toastTimer.current = window.setTimeout(() => setToast(null), action ? 4000 : 2500)
  }, [])

  const reload = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([store.loadCatalog(), store.loadActive()])
      setCatalog(c)
      setActive(a)
      setLoaded(true)
      setVersion((v) => v + 1)
    } catch (e) {
      console.error(e)
      setOnline(false)
    }
  }, [])

  const scheduleReload = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => (pending.current > 0 ? scheduleReloadRef.current() : reload()), 150)
  }, [reload])
  const scheduleReloadRef = useRef(scheduleReload)
  scheduleReloadRef.current = scheduleReload

  useEffect(() => {
    reload()
    return store.subscribe(scheduleReload, setOnline)
  }, [reload, scheduleReload])

  /** Esegue un'operazione; in caso di errore mostra il messaggio e riallinea. */
  const run = useCallback(
    async (fn: () => Promise<void>): Promise<boolean> => {
      pending.current++
      try {
        await fn()
        return true
      } catch (e) {
        showToast(e instanceof UserError ? e.message : 'Errore di connessione, riprova')
        if (!(e instanceof UserError)) console.error(e)
        return false
      } finally {
        pending.current--
        scheduleReload()
      }
    },
    [scheduleReload, showToast],
  )

  const value = useMemo<Data>(
    () => ({
      me, catalog, active, loaded, online, version, toast, showToast,

      addItem: async (i) => {
        const input: AddInput = { ...i, added_by: me }
        const now = new Date().toISOString()
        // aggiornamento ottimistico: il tocco si vede subito
        setActive((list) => {
          const idx = list.findIndex((x) => normName(x.name) === normName(i.name))
          if (idx >= 0) return list.map((x, k) => (k === idx ? mergeIntoExisting(x, input, now) : x))
          const cat = catalog.find((c) => normName(c.name) === normName(i.name))
          return [...list, {
            id: `tmp-${now}`, catalog_id: cat?.id ?? null, name: cat?.name ?? i.name.trim(), emoji: cat?.emoji ?? i.emoji ?? '🛒',
            category: cat?.category ?? i.category ?? 'cucina', qty: i.qty, unit: i.unit ?? cat?.default_unit ?? 'pz',
            note: i.note?.trim() || null, ...normalizeUrgency(i), added_by: [me], status: 'active', taken: false,
            taken_by: null, taken_at: null, trip_id: null, created_at: now, updated_at: now,
          }]
        })
        await run(() => store.addItem(input))
      },
      updateItem: async (id, p) => {
        setActive((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
        await run(() => store.updateItem(id, p))
      },
      deleteItem: async (id) => {
        setActive((l) => l.filter((x) => x.id !== id))
        await run(() => store.deleteItem(id))
      },
      setTaken: async (id, taken) => {
        setActive((l) => l.map((x) => (x.id === id ? { ...x, taken, taken_by: taken ? me : null } : x)))
        await run(() => store.setTaken(id, taken, me))
      },
      closeTrip: () => run(() => store.closeTrip(me)),
      updateCatalog: (id, p) => run(() => store.updateCatalog(id, p)),
      deleteCatalog: async (id) => { await run(() => store.deleteCatalog(id)) },
    }),
    [me, catalog, active, loaded, online, version, toast, showToast, run],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
