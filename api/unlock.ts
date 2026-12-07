// Vercel Function: verifica il PIN del locale e abilita il telefono.
// Il PIN vive solo qui (variabile d'ambiente APP_PIN), non finisce mai nel codice del sito.
//
// Il client fa prima un login anonimo su Supabase, poi chiama questa funzione con
// il proprio access token + il PIN. Se il PIN è giusto, l'utente anonimo viene
// registrato in `devices` e da quel momento le policy RLS gli aprono i dati.
import { createClient } from '@supabase/supabase-js'
import { timingSafeEqual } from 'node:crypto'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function samePin(a: string, b: string) {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

export async function POST(request: Request): Promise<Response> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const pin = process.env.APP_PIN
  if (!url || !serviceKey || !pin) return json(500, { error: 'Server non configurato' })

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'Sessione mancante' })

  let body: { pin?: unknown; name?: unknown }
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'Richiesta non valida' })
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return json(401, { error: 'Sessione non valida' })

  if (typeof body.pin !== 'string' || !samePin(body.pin.trim(), pin)) {
    // rallenta i tentativi a raffica
    await new Promise((r) => setTimeout(r, 1200))
    return json(403, { error: 'PIN errato' })
  }

  const name = typeof body.name === 'string' ? body.name.slice(0, 40) : null
  const { error: insErr } = await admin.from('devices').upsert({ user_id: data.user.id, staff_name: name })
  if (insErr) return json(500, { error: 'Errore database' })
  return json(200, { ok: true })
}
