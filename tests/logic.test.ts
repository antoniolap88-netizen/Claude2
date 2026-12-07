import { describe, expect, it } from 'vitest'
import { buildWhatsAppMessage, groupByUrgency, mergeIntoExisting, mergeNotes, higherUrgency, capitalize } from '../src/lib/logic'
import { dueLabel } from '../src/lib/dates'
import type { ListItem } from '../src/lib/types'

let n = 0
function item(p: Partial<ListItem>): ListItem {
  return {
    id: String(++n), catalog_id: null, name: 'X', emoji: '🛒', category: 'cucina', qty: null, unit: 'pz', note: null,
    urgency: 'normal', due_date: null, added_by: [], status: 'active', taken: false, taken_by: null, taken_at: null,
    trip_id: null, created_at: '2026-12-08T10:00:00Z', updated_at: '2026-12-08T10:00:00Z', ...p,
  }
}

const today = new Date(2026, 11, 8) // martedì 8/12

describe('messaggio WhatsApp', () => {
  it('rispetta il formato richiesto', () => {
    const items = [
      item({ name: 'Lattuga', emoji: '🥬', qty: 2, urgency: 'urgent', added_by: ['Antonio'] }),
      item({ name: 'Mozzarelle', emoji: '🧀', qty: 2, urgency: 'urgent', added_by: ['Sara'] }),
      item({ name: 'Latte', emoji: '🥛', qty: null, unit: 'L', urgency: 'urgent', added_by: ['Mary'] }),
      item({ name: 'Pizze', emoji: '🍕', qty: 35, note: 'compleanno', urgency: 'date', due_date: '2026-12-09', added_by: ['Sara'] }),
      item({ name: 'Nuggets', emoji: '🍗', qty: 2, unit: 'cartoni', urgency: 'date', due_date: '2026-12-09' }),
      item({ name: 'Patatine', emoji: '🍟', qty: 4, urgency: 'date', due_date: '2026-12-09' }),
      item({ name: 'Peperoni', emoji: '🫑', qty: 1, unit: 'kg', urgency: 'date', due_date: '2026-12-09' }),
      item({ name: 'Scaglie di grana', emoji: '🧀', qty: 1, unit: 'buste' }),
      item({ name: 'Piattini crepes', emoji: '🍽️', category: 'pulizia' }),
      item({ name: 'Pellicola', emoji: '🧻', qty: 2, category: 'pulizia' }),
    ]
    expect(buildWhatsAppMessage(items, today)).toBe(
      [
        '🛒 *LISTA SPESA – mar 8/12*',
        '',
        '🔴 *URGENTE*',
        '🥛 Latte',
        '🥬 Lattuga x2',
        '🧀 Mozzarelle x2',
        '',
        '🟡 *ENTRO MERCOLEDÌ*',
        '🍗 Nuggets – 2 cartoni',
        '🍟 Patatine x4',
        '🫑 Peperoni 1kg',
        '🍕 Pizze x35 _(compleanno)_',
        '',
        '⚪ *NON URGENTE*',
        '🧀 Scaglie di grana – 1 busta',
        '🧻 Pellicola x2',
        '🍽️ Piattini crepes',
        '',
        '_Aggiunto da: Anto, Sara, Mary_',
      ].join('\n'),
    )
  })

  it('non mostra gruppi vuoti e ordina le date', () => {
    const msg = buildWhatsAppMessage(
      [
        item({ name: 'B', urgency: 'date', due_date: '2026-12-20' }),
        item({ name: 'A', urgency: 'date', due_date: '2026-12-10' }),
      ],
      today,
    )
    expect(msg).toBe('🛒 *LISTA SPESA – mar 8/12*\n\n🟡 *ENTRO GIOVEDÌ*\n🛒 A\n\n🟡 *ENTRO DOM 20/12*\n🛒 B')
  })
})

describe('fusione dei doppioni', () => {
  it('somma quantità, unisce note, alza urgenza, aggiunge autore', () => {
    const base = item({ name: 'Pomodori', qty: 1, unit: 'kg', note: 'poco maturi', added_by: ['Sara'], due_date: '2026-12-12', urgency: 'date' })
    const m = mergeIntoExisting(base, { name: 'pomodori', qty: 2, unit: 'kg', note: 'Poco maturi, ramati', urgency: 'date', due_date: '2026-12-10', added_by: 'Mary' }, 'now')
    expect(m.qty).toBe(3)
    expect(m.note).toBe('poco maturi, ramati')
    expect(m.urgency).toBe('date')
    expect(m.due_date).toBe('2026-12-10')
    expect(m.added_by).toEqual(['Sara', 'Mary'])
  })
  it('unità diverse vanno in nota', () => {
    const m = mergeIntoExisting(item({ qty: 2, unit: 'pz' }), { name: 'x', qty: 1, unit: 'cartoni', urgency: 'urgent', added_by: 'Sonny' }, 'now')
    expect(m.qty).toBe(2)
    expect(m.note).toBe('+ 1 cartone')
    expect(m.urgency).toBe('urgent')
  })
  it('una richiesta non urgente non abbassa l’urgenza', () => {
    expect(higherUrgency({ urgency: 'urgent', due_date: null }, { urgency: 'normal', due_date: null }).urgency).toBe('urgent')
    expect(mergeNotes(null, '  ')).toBeNull()
  })
})

describe('varie', () => {
  it('etichette date', () => {
    expect(dueLabel('2026-12-08', today)).toBe('oggi')
    expect(dueLabel('2026-12-14', today)).toBe('lunedì')
    expect(dueLabel('2026-12-15', today)).toBe('mar 15/12')
    expect(capitalize("'nduja  calabra")).toBe("'Nduja calabra")
  })
  it('gruppi in ordine', () => {
    const g = groupByUrgency([item({}), item({ urgency: 'urgent' }), item({ urgency: 'date', due_date: '2026-12-09' })])
    expect(g.map((x) => x.kind)).toEqual(['urgent', 'date', 'normal'])
  })
})

import { pizzasFor } from '../src/lib/birthday'
describe('pizze per compleanno', () => {
  it('1 pizza ogni 2 bambini, speciali a parte', () => {
    expect(pizzasFor(20, 0)).toEqual({ regular: 10, special: 0 })
    expect(pizzasFor(21, 0)).toEqual({ regular: 11, special: 0 })
    expect(pizzasFor(20, 3)).toEqual({ regular: 9, special: 3 })
    expect(pizzasFor(20, 3, { kidsPerPizza: 2, specialKidsPerPizza: 2 })).toEqual({ regular: 9, special: 2 })
    expect(pizzasFor(0, 0)).toEqual({ regular: 0, special: 0 })
    expect(pizzasFor(2, 5)).toEqual({ regular: 0, special: 2 })
  })
})
