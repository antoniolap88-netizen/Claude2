import { beforeEach, describe, expect, it } from 'vitest'
import { handleApi } from '../server/api'
import { memoryKV, type KV } from '../server/kv'
import type { History, State } from '../src/lib/ops'

const env = { APP_PIN: '482913' }
let kv: KV
let token = ''

async function api(path: string, opts: { method?: string; body?: unknown; name?: string; headers?: Record<string, string>; tok?: string } = {}) {
  const r = await handleApi(
    new Request(`http://x/api/${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers: { authorization: `Bearer ${opts.tok ?? token}`, 'x-staff-name': opts.name ?? 'Sara', ...opts.headers },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    }),
    kv,
    env,
  )
  return { status: r.status, etag: r.headers.get('etag'), data: r.status === 304 ? null : await r.json() }
}
const op = (o: unknown, name?: string) => api('op', { body: { op: o }, name })

beforeEach(async () => {
  kv = memoryKV()
  token = (await api('unlock', { body: { pin: '482913' } })).data.token
})

describe('API', () => {
  it('PIN: sbagliato → 403, senza token → 401, cambio PIN invalida i token', async () => {
    expect((await api('unlock', { body: { pin: '0000' } })).status).toBe(403)
    expect((await api('state', { tok: 'abc.def' })).status).toBe(401)
    expect((await api('state')).status).toBe(200)
    const r = await handleApi(new Request('http://x/api/state', { headers: { authorization: `Bearer ${token}` } }), kv, { APP_PIN: 'nuovo' })
    expect(r.status).toBe(401)
  })

  it('primo avvio: catalogo iniziale; polling con 304', async () => {
    const s = await api('state')
    expect((s.data as State).catalog.length).toBe(90)
    expect((await api('state', { headers: { 'if-none-match': s.etag! } })).status).toBe(304)
  })

  it('aggiunte contemporanee non si perdono e si fondono', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) =>
      op({ type: 'add', input: { name: 'pizze', qty: 1, urgency: i === 7 ? 'urgent' : 'normal' } }, i % 2 ? 'Mary' : 'Sara')))
    const s = (await api('state')).data as State
    expect(s.items.length).toBe(1)
    expect(s.items[0]).toMatchObject({ name: 'Pizze', qty: 20, urgency: 'urgent' })
    expect(s.items[0].added_by.sort()).toEqual(['Mary', 'Sara'])
    expect(s.catalog.find((c) => c.name === 'Pizze')!.use_count).toBe(20)
  })

  it('chiudi spesa: le prese vanno nello storico, le altre restano', async () => {
    await op({ type: 'add', input: { name: 'Lime', qty: 2, urgency: 'normal' } })
    let s = (await op({ type: 'add', input: { name: 'Zenzero', qty: 1, urgency: 'normal', emoji: '🫚', category: 'bar' } })).data as State
    expect(s.catalog.some((c) => c.name === 'Zenzero' && c.category === 'bar')).toBe(true)
    const lime = s.items.find((i) => i.name === 'Lime')!
    await op({ type: 'taken', id: lime.id, taken: true }, 'Sonny')
    s = (await op({ type: 'closeTrip' }, 'Sonny')).data as State
    expect(s.items.map((i) => i.name)).toEqual(['Zenzero'])
    const h = (await api('history')).data as History
    expect(h.trips).toMatchObject([{ closed_by: 'Sonny', item_count: 1 }])
    expect(h.items).toMatchObject([{ name: 'Lime', status: 'bought', taken_by: 'Sonny' }])
    expect((await op({ type: 'closeTrip' })).status).toBe(400)
  })

  it('svuota lista', async () => {
    await op({ type: 'add', input: { name: 'Lime', qty: 2, urgency: 'normal' } })
    await op({ type: 'add', input: { name: 'Gin', qty: 1, urgency: 'urgent' } })
    const s = (await op({ type: 'clear' })).data as State
    expect(s.items).toEqual([])
    expect(s.catalog.find((c) => c.name === 'Lime')!.use_count).toBe(1)
  })

  it('rifiuta dati non validi', async () => {
    expect((await op({ type: 'add', input: { name: 'x', qty: -3, urgency: 'normal' } })).status).toBe(400)
    expect((await op({ type: 'add', input: { name: 'x', qty: 1, unit: 'tonnellate' } })).status).toBe(400)
    expect((await op({ type: 'boh' })).status).toBe(400)
  })

  it('calendario non collegato → 501', async () => {
    expect((await api('birthdays')).status).toBe(501)
  })
})
