import { describe, expect, it } from 'vitest'
import { eventStart, readCounts, toEvents } from '../src/lib/calendar'

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'UID:abc123@google.com',
  'DTSTART;TZID=Europe/Rome:20261212T160000',
  'SUMMARY:Compleanno Marco (8 anni)',
  'DESCRIPTION:Mamma Laura 333…\\n20 bambini\\, 2 celiaci\\, uno intollerante al la',
  ' ttosio. Torta portata da loro',
  'BEGIN:VALARM',
  'DESCRIPTION:promemoria 99 bambini',
  'END:VALARM',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:x2',
  'DTSTART:20261213T150000Z',
  'SUMMARY:Festa Giulia',
  'DESCRIPTION:Bambini: 14 - una celiaca',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:x3',
  'DTSTART;VALUE=DATE:20261210',
  'SUMMARY:Manutenzione piste',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:old',
  'DTSTART;VALUE=DATE:20261101',
  'SUMMARY:Compleanno vecchio',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:canc',
  'DTSTART;VALUE=DATE:20261211',
  'STATUS:CANCELLED',
  'SUMMARY:Compleanno annullato',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

describe('calendario', () => {
  it('legge gli eventi nel periodo, in ordine', () => {
    const ev = toEvents(ICS, '2026-12-07', '2026-12-31')
    expect(ev.map((e) => e.title)).toEqual(['Manutenzione piste', 'Compleanno Marco (8 anni)', 'Festa Giulia'])
    const [piste, marco, giulia] = ev
    expect(piste.isBirthday).toBe(false)
    expect(marco).toMatchObject({ date: '2026-12-12', time: '16:00', kids: 20, celiac: 2, lactose: 1, isBirthday: true })
    expect(giulia).toMatchObject({ date: '2026-12-13', time: '16:00', kids: 14, celiac: 1, lactose: null })
  })
  it('capisce vari modi di scrivere', () => {
    expect(readCounts('Festa 18 bimbi, nessuna allergia')).toEqual({ kids: 18, celiac: null, lactose: null })
    expect(readCounts('invitati 25; 1 bambino celiaco; 2 senza lattosio')).toMatchObject({ kids: 25, celiac: 1, lactose: 2 })
    expect(readCounts('12 pax - c’è un celiaco')).toMatchObject({ kids: 12, celiac: 1 })
    expect(readCounts('Lattosio: 3')).toMatchObject({ lactose: 3 })
  })
  it('formato del calendario del locale: "Comply Nome xN (1 CELIACO)"', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      ...[
        ['a', '20261211T160000', 'Comply Mario x15 (1 CELIACO)'],
        ['b', '20261211T183000', 'Comply Luca'],
        ['c', '20261218T183000', 'Comply Anna x30 (2 celiaci\\, 1 intollerante)'],
        ['d', '20261211T080000', 'Probabile arrivo piadine'],
        ['e', '20261219T160000', 'Anto 16-20/sara 20-02'],
      ].flatMap(([u, d, s]) => ['BEGIN:VEVENT', `UID:${u}`, `DTSTART;TZID=Europe/Rome:${d}`, `SUMMARY:${s.replace(/\\\\/g, '\\')}`, 'END:VEVENT']),
      'END:VCALENDAR',
    ].join('\r\n')
    const ev = toEvents(ics, '2026-12-07', '2026-12-31')
    const by = (t: string) => ev.find((e) => e.title.startsWith(t))!
    expect(by('Comply Mario')).toMatchObject({ isBirthday: true, kids: 15, celiac: 1, lactose: null })
    expect(by('Comply Luca')).toMatchObject({ isBirthday: true, kids: null })
    expect(by('Comply Anna')).toMatchObject({ isBirthday: true, kids: 30, celiac: 2, lactose: 1 })
    expect(by('Probabile').isBirthday).toBe(false)
    expect(by('Anto').isBirthday).toBe(false)
  })

  it('converte UTC in ora di Roma', () => {
    expect(eventStart({ value: '20261231T233000Z', params: {} })).toEqual({ date: '2027-01-01', time: '00:30' })
  })
})
