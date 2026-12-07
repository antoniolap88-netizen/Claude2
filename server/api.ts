// API dell'app. Gira come Netlify Function (netlify/functions/api.ts) e, in sviluppo,
// dentro il server di Vite (vite.config.ts).
//
//   POST /api/unlock     { pin, name }  → { token }
//   GET  /api/state      lista attiva + catalogo (ETag / 304 per il polling)
//   POST /api/op         { op }         → nuovo stato
//   GET  /api/history    spese chiuse
//   GET  /api/birthdays  feste dal calendario condiviso
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { plusDays, romeToday, toEvents } from '../src/lib/calendar'
import { OpError, applyOp, emptyHistory, seedState, validateOp, type History, type State } from '../src/lib/ops'
import { update, type KV } from './kv'

export interface Env {
  APP_PIN?: string
  SESSION_SECRET?: string
  CALENDAR_ICS_URL?: string
  CALENDAR_DAYS?: string
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })

const eq = (a: string, b: string) => {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

// Il token del telefono è firmato con un segreto che dipende dal PIN:
// se cambi APP_PIN, tutti i telefoni devono reinserirlo.
const secret = (env: Env) => env.SESSION_SECRET || `spesa:${env.APP_PIN}`
const sign = (env: Env, id: string) => createHmac('sha256', secret(env)).update(id).digest('base64url')
function checkToken(req: Request, env: Env): boolean {
  const t = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const [id, sig] = t.split('.')
  return !!id && !!sig && eq(sig, sign(env, id))
}

const ETAG = (rev: number) => `"r${rev}"`

async function readState(kv: KV): Promise<State> {
  const cur = await kv.get<State>('state')
  if (cur) return cur.data
  // primo avvio: crea lo stato con il catalogo iniziale
  return (await update(kv, 'state', seedState, () => null)).data
}

export async function handleApi(req: Request, kv: KV, env: Env): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/^\/api\/?/, '').replace(/\/$/, '')
  if (!env.APP_PIN) return json(500, { error: 'Server non configurato: manca APP_PIN' })

  try {
    if (path === 'unlock' && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { pin?: unknown }
      if (typeof body.pin !== 'string' || !eq(body.pin.trim(), env.APP_PIN)) {
        await new Promise((r) => setTimeout(r, 1200)) // rallenta i tentativi a raffica
        return json(403, { error: 'PIN errato' })
      }
      const id = randomUUID()
      return json(200, { token: `${id}.${sign(env, id)}` })
    }

    if (!checkToken(req, env)) return json(401, { error: 'PIN richiesto' })
    const me = (req.headers.get('x-staff-name') ?? '').slice(0, 40) || 'Staff'

    if (path === 'state' && req.method === 'GET') {
      const s = await readState(kv)
      if (req.headers.get('if-none-match') === ETAG(s.rev)) return new Response(null, { status: 304, headers: { etag: ETAG(s.rev) } })
      return json(200, s, { etag: ETAG(s.rev) })
    }

    if (path === 'op' && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { op?: unknown }
      const op = validateOp(body.op, decodeURIComponent(me))
      await readState(kv) // assicura che lo stato esista
      const { data, result } = await update(kv, 'state', seedState, (s) => {
        const r = applyOp(s, op)
        s.rev++
        return r
      })
      if (result.trip && result.closed) {
        const { trip, closed } = result
        await update(kv, 'history', emptyHistory, (h: History) => {
          h.trips.push(trip)
          h.items.push(...closed)
        })
      }
      return json(200, data, { etag: ETAG(data.rev) })
    }

    if (path === 'history' && req.method === 'GET') {
      const h = (await kv.get<History>('history'))?.data ?? emptyHistory()
      return json(200, h)
    }

    if (path === 'birthdays' && req.method === 'GET') {
      if (!env.CALENDAR_ICS_URL) return json(501, { error: 'Calendario non collegato (manca CALENDAR_ICS_URL)' })
      const days = Math.min(Number(env.CALENDAR_DAYS) || 45, 180)
      let text: string
      try {
        const r = await fetch(env.CALENDAR_ICS_URL.replace(/^webcal:/i, 'https:'), { headers: { accept: 'text/calendar' } })
        if (!r.ok) return json(502, { error: `Calendario non raggiungibile (${r.status})` })
        text = await r.text()
      } catch {
        return json(502, { error: 'Calendario non raggiungibile' })
      }
      const today = romeToday()
      return json(200, { events: toEvents(text, today, plusDays(today, days)) })
    }

    return json(404, { error: 'Non trovato' })
  } catch (e) {
    if (e instanceof OpError) return json(400, { error: e.message })
    console.error(e)
    return json(500, { error: 'Errore del server' })
  }
}
