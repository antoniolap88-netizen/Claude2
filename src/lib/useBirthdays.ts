import { useCallback, useEffect, useState } from 'react'
import { useData } from './data'
import { UserError } from './store'
import { store } from './storeInstance'
import type { BirthdayOrder, CalendarEvent } from './types'

// il calendario si rilegge al massimo ogni 5 minuti
let cache: { at: number; events: CalendarEvent[] | null; error: string | null } | null = null
let inflight: Promise<void> | null = null

async function fetchCalendar(force: boolean) {
  if (!force && cache && Date.now() - cache.at < 5 * 60_000) return
  inflight ??= store
    .loadCalendar()
    .then((events) => { cache = { at: Date.now(), events, error: null } })
    .catch((e) => {
      if (!(e instanceof UserError)) console.error(e)
      cache = { at: Date.now(), events: null, error: e instanceof UserError ? e.message : 'Calendario non raggiungibile' }
    })
    .finally(() => { inflight = null })
  await inflight
}

export function useBirthdays() {
  const { version } = useData()
  const [events, setEvents] = useState<CalendarEvent[] | null>(cache?.events ?? null)
  const [error, setError] = useState<string | null>(cache?.error ?? null)
  const [loading, setLoading] = useState(!cache)
  const [orders, setOrders] = useState<BirthdayOrder[]>([])

  const reload = useCallback(async (force = false) => {
    setLoading(true)
    await fetchCalendar(force)
    setEvents(cache?.events ?? null)
    setError(cache?.error ?? null)
    setLoading(false)
  }, [])

  useEffect(() => { reload() }, [reload])
  useEffect(() => { store.loadBirthdayOrders().then(setOrders).catch(console.error) }, [version])

  return { events, error, loading, orders, reload }
}
