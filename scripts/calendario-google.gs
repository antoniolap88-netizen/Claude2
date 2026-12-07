/**
 * Google Apps Script: trasforma il calendario delle feste in un link iCal
 * che l'app della spesa può leggere. Gira col TUO account Google: basta
 * che tu veda il calendario (anche se l'ha creato un'altra persona).
 *
 * Come si usa: vedi README → "Calendario senza link segreto (Apps Script)".
 */

// ID del calendario (Impostazioni → il calendario → Integra calendario → ID calendario)
const CALENDAR_ID = '6dned822tv3mbj25b7u5s9njcc@group.calendar.google.com'

// Parola segreta: cambiala! Senza questa nessuno può leggere il calendario dal link.
const KEY = 'CAMBIAMI-con-una-parola-lunga'

// Quanti giorni in avanti
const DAYS = 60

function doGet(e) {
  if (!e || !e.parameter || e.parameter.key !== KEY) {
    return ContentService.createTextOutput('Accesso negato')
  }
  const cal = CalendarApp.getCalendarById(CALENDAR_ID)
  if (!cal) return ContentService.createTextOutput('Calendario non trovato')

  const from = new Date()
  from.setHours(0, 0, 0, 0)
  const to = new Date(from.getTime() + DAYS * 86400000)

  const clean = (s) =>
    String(s || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
  const esc = (s) => clean(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;')
  const fmt = (d, p) => Utilities.formatDate(d, 'Europe/Rome', p)

  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//spesa-bowling-lucca//IT']
  cal.getEvents(from, to).forEach((ev) => {
    out.push(
      'BEGIN:VEVENT',
      'UID:' + ev.getId(),
      ev.isAllDayEvent()
        ? 'DTSTART;VALUE=DATE:' + fmt(ev.getAllDayStartDate(), 'yyyyMMdd')
        : 'DTSTART;TZID=Europe/Rome:' + fmt(ev.getStartTime(), "yyyyMMdd'T'HHmmss"),
      'SUMMARY:' + esc(ev.getTitle()),
      'DESCRIPTION:' + esc(ev.getDescription()),
      'END:VEVENT',
    )
  })
  out.push('END:VCALENDAR')
  return ContentService.createTextOutput(out.join('\r\n')).setMimeType(ContentService.MimeType.ICAL)
}
