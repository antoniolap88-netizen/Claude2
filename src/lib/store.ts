// Collegamento al server (/api). Il "tempo reale" è un controllo ogni pochi secondi
// mentre l'app è aperta: il server risponde 304 se non è cambiato niente.
import type { History, Op, State } from './ops'
import type { CalendarEvent } from './types'

export class UserError extends Error {}

const TOKEN_KEY = 'spesa-token'
const NAME_KEY = 'spesa-nome'
const POLL_MS = 4000

async function call<T>(path: string, init: RequestInit = {}): Promise<{ status: number; data: T | null; etag: string | null }> {
  const res = await fetch(`/api/${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${localStorage.getItem(TOKEN_KEY) ?? ''}`,
      'x-staff-name': encodeURIComponent(localStorage.getItem(NAME_KEY) ?? ''),
      ...init.headers,
    },
  })
  if (res.status === 304) return { status: 304, data: null, etag: res.headers.get('etag') }
  const data = await res.json().catch(() => null)
  if (res.status === 401) {
    localStorage.removeItem(TOKEN_KEY)
    window.dispatchEvent(new Event('spesa-locked'))
  }
  if (!res.ok) throw new UserError((data as { error?: string })?.error ?? 'Errore di connessione')
  return { status: res.status, data: data as T, etag: res.headers.get('etag') }
}

export const store = {
  hasToken: () => !!localStorage.getItem(TOKEN_KEY),

  async unlock(pin: string) {
    const r = await call<{ token: string }>('unlock', { method: 'POST', body: JSON.stringify({ pin }) })
    localStorage.setItem(TOKEN_KEY, r.data!.token)
  },
  lock() {
    localStorage.removeItem(TOKEN_KEY)
  },

  async loadState(): Promise<State> {
    return (await call<State>('state')).data!
  },
  async apply(op: Op): Promise<State> {
    return (await call<State>('op', { method: 'POST', body: JSON.stringify({ op }) })).data!
  },
  async loadHistory(): Promise<History> {
    return (await call<History>('history')).data!
  },
  async loadCalendar(): Promise<CalendarEvent[]> {
    return (await call<{ events: CalendarEvent[] }>('birthdays')).data!.events
  },

  /** Controlla gli aggiornamenti finché l'app è in primo piano. */
  subscribe(onState: (s: State) => void, onOnline: (ok: boolean) => void): () => void {
    let etag: string | null = null
    let timer: number | undefined
    let stopped = false
    const tick = async () => {
      window.clearTimeout(timer)
      if (stopped) return
      if (document.visibilityState === 'visible') {
        try {
          const r = await call<State>('state', { headers: etag ? { 'if-none-match': etag } : {} })
          etag = r.etag
          if (r.data) onState(r.data)
          onOnline(true)
        } catch (e) {
          onOnline(false)
          if (!(e instanceof UserError)) console.warn(e)
        }
      }
      if (!stopped) timer = window.setTimeout(tick, POLL_MS)
    }
    const onVis = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', onVis)
    tick()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', onVis)
    }
  },
}
