import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'

const sql = (f: string) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8')
const U1 = '11111111-1111-1111-1111-111111111111'
const U2 = '22222222-2222-2222-2222-222222222222'
let db: PGlite

// Simula l'ambiente Supabase: ruoli e auth.uid()
const STUB = `
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`

async function as(user: string, fn: () => Promise<unknown>) {
  await db.exec(`set request.jwt.claim.sub = '${user}'; set role authenticated;`)
  try { return await fn() } finally { await db.exec('reset role;') }
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUB)
  await db.exec(sql('0001_init.sql'))
  await db.exec(sql('0002_seed.sql'))
  await db.exec(sql('0003_birthdays.sql'))
  await db.exec('grant select, insert, update, delete on all tables in schema public to authenticated;')
  await db.query('insert into devices (user_id, staff_name) values ($1, $2)', [U1, 'Sara'])
})

describe('schema Supabase', () => {
  it('carica il catalogo iniziale', async () => {
    const r = await db.query<{ n: number }>('select count(*)::int as n from catalog_items')
    expect(r.rows[0].n).toBe(90)
  })

  it('un telefono senza PIN non vede nulla', async () => {
    const r = (await as(U2, () => db.query('select * from catalog_items'))) as { rows: unknown[] }
    expect(r.rows.length).toBe(0)
    await expect(as(U2, () => db.query(`select add_item('Lime', 'Asia')`))).rejects.toThrow()
  })

  it('aggiunge e fonde i doppioni', async () => {
    await as(U1, async () => {
      await db.query(`select add_item('Pomodori', 'Sara', 1, 'kg', 'poco maturi', 'date', '2026-12-12')`)
      await db.query(`select add_item('  pomodori ', 'Mary', 2, 'kg', 'Poco maturi, ramati', 'date', '2026-12-10')`)
      await db.query(`select add_item('pomodori', 'Sara', 1, 'cartoni', null, 'normal')`)
    })
    const r = await db.query<Record<string, unknown>>(`select * from list_items where status='active'`)
    expect(r.rows.length).toBe(1)
    const it0 = r.rows[0]
    expect(it0.name).toBe('Pomodori')
    expect(Number(it0.qty)).toBe(3)
    expect(it0.note).toBe('poco maturi, ramati, + 1 cartone')
    expect(it0.urgency).toBe('date')
    expect((it0.due_date as Date).getDate()).toBe(10)
    expect(it0.added_by).toEqual(['Sara', 'Mary'])
    const c = await db.query<{ use_count: number }>(`select use_count from catalog_items where name='Pomodori'`)
    expect(c.rows[0].use_count).toBe(3)
  })

  it('urgente vince sulla data; crea articoli nuovi nel catalogo', async () => {
    await as(U1, async () => {
      await db.query(`select add_item('Pomodori', 'Asia', null, null, null, 'urgent')`)
      await db.query(`select add_item('Zenzero', 'Asia', 1, 'pz', null, 'normal', null, '🫚', 'bar')`)
    })
    const r = await db.query<{ urgency: string; due_date: unknown }>(`select urgency, due_date from list_items where name='Pomodori'`)
    expect(r.rows[0]).toEqual({ urgency: 'urgent', due_date: null })
    const c = await db.query<{ category: string }>(`select category from catalog_items where name='Zenzero'`)
    expect(c.rows[0].category).toBe('bar')
  })

  it('feste: visibili solo ai telefoni abilitati', async () => {
    await as(U1, () => db.query(`insert into birthday_orders (event_uid, event_date, pizzas) values ('x@1', '2026-12-12', 9)`))
    const a = (await as(U1, () => db.query('select * from birthday_orders'))) as { rows: unknown[] }
    const b = (await as(U2, () => db.query('select * from birthday_orders'))) as { rows: unknown[] }
    expect([a.rows.length, b.rows.length]).toEqual([1, 0])
  })

  it('chiudi spesa sposta solo le voci prese', async () => {
    await as(U1, async () => {
      await db.query(`update list_items set taken = true, taken_by = 'Sonny' where name = 'Zenzero'`)
      await db.query(`select close_trip('Sonny')`)
    })
    const r = await db.query<{ name: string; status: string }>(`select name, status from list_items order by name`)
    expect(r.rows).toEqual([{ name: 'Pomodori', status: 'active' }, { name: 'Zenzero', status: 'bought' }])
    await expect(as(U1, () => db.query(`select close_trip('Sonny')`))).rejects.toThrow(/Nessuna voce presa/)
    // si può richiedere di nuovo un articolo già comprato
    await as(U1, () => db.query(`select add_item('Zenzero', 'Pier')`))
    const n = await db.query<{ n: number }>(`select count(*)::int n from list_items where name='Zenzero'`)
    expect(n.rows[0].n).toBe(2)
  })
})
