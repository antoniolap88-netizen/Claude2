// Esegue lo script con finti servizi Google e passa l'uscita al lettore dell'app
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { toEvents } from '../src/lib/calendar'

it('lo script Apps Script produce un iCal che l’app legge', () => {
  const src = readFileSync(new URL('../scripts/calendario-google.gs', import.meta.url), 'utf8').replace("'CAMBIAMI-con-una-parola-lunga'", "'k'")
  const d = (s: string) => new Date(s)
  const events = [
    { id: 'e1@google.com', allDay: false, start: d('2026-12-12T16:00:00+01:00'), title: 'Compleanno Marco, 8 anni', desc: 'Mamma Laura 333 1234567<br>20 bambini<br>2 celiaci; 1 intollerante al lattosio' },
    { id: 'e2@google.com', allDay: true, start: d('2026-12-13T00:00:00+01:00'), title: 'Festa Giulia', desc: '<b>Bambini: 14</b>' },
  ]
  const fake = {
    ContentService: { createTextOutput: (t: string) => ({ text: t, setMimeType() { return this } }), MimeType: { ICAL: 'ical' } },
    CalendarApp: { getCalendarById: () => ({ getEvents: () => events.map((e) => ({
      getId: () => e.id, isAllDayEvent: () => e.allDay, getAllDayStartDate: () => e.start, getStartTime: () => e.start,
      getTitle: () => e.title, getDescription: () => e.desc })) }) },
    Utilities: { formatDate: (dt: Date, _tz: string, p: string) => {
      const r = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(dt)
      const g = (t: string) => r.find((x) => x.type === t)!.value
      return p === 'yyyyMMdd' ? g('year') + g('month') + g('day') : `${g('year')}${g('month')}${g('day')}T${g('hour')}${g('minute')}${g('second')}`
    } },
  }
  const doGet = new Function(...Object.keys(fake), src + '\nreturn doGet')(...Object.values(fake))
  expect(doGet({ parameter: { key: 'sbagliata' } }).text).toBe('Accesso negato')
  const ics = doGet({ parameter: { key: 'k' } }).text
  const ev = toEvents(ics, '2026-12-01', '2026-12-31')
  expect(ev).toMatchObject([
    { date: '2026-12-12', time: '16:00', title: 'Compleanno Marco, 8 anni', kids: 20, celiac: 2, lactose: 1, isBirthday: true },
    { date: '2026-12-13', time: null, title: 'Festa Giulia', kids: 14, celiac: null, isBirthday: true },
  ])
  console.log(ev.map((e) => `${e.date} ${e.title}: ${e.kids} bimbi, ${e.celiac ?? 0} celiaci, ${e.lactose ?? 0} lattosio`).join('\n'))
})
