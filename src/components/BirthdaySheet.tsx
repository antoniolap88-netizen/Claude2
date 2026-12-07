import { useEffect, useMemo, useState } from 'react'
import { PIZZA, PIZZA_SPECIAL, loadRules, pizzasFor, saveRules, type PizzaRules } from '../lib/birthday'
import { shortName } from '../lib/constants'
import { useData } from '../lib/data'
import { addDays, dayDiff, parseISODate, shortDate, toISODate, whenLabel } from '../lib/dates'
import { store } from '../lib/storeInstance'
import { useBirthdays } from '../lib/useBirthdays'
import type { BirthdayOrder, CalendarEvent, Urgency } from '../lib/types'
import { Button, Sheet, Stepper, UrgencyPicker } from './ui'

type Party = Pick<CalendarEvent, 'uid' | 'date' | 'time' | 'title' | 'description' | 'kids' | 'celiac' | 'lactose'> & { manual?: boolean }

const specialOf = (e: Pick<CalendarEvent, 'celiac' | 'lactose'>) => (e.celiac ?? 0) + (e.lactose ?? 0)

function DateBadge({ iso }: { iso: string }) {
  const d = parseISODate(iso)
  return (
    <span className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-amber py-1 text-ink">
      <span className="text-xs font-bold uppercase">{shortDate(d).split(' ')[0]}</span>
      <span className="font-display text-3xl leading-none">{d.getDate()}</span>
    </span>
  )
}

function Counts({ e }: { e: Pick<CalendarEvent, 'kids' | 'celiac' | 'lactose'> }) {
  return (
    <span className="mt-1 flex flex-wrap gap-1.5 text-sm">
      <span className={`rounded-md px-1.5 ${e.kids ? 'bg-panel2' : 'bg-dot/20 text-dot'}`}>{e.kids ? `👧 ${e.kids} bambini` : 'n° bambini ?'}</span>
      {!!e.celiac && <span className="rounded-md bg-panel2 px-1.5">🌾 {e.celiac} celiac{e.celiac === 1 ? 'o' : 'i'}</span>}
      {!!e.lactose && <span className="rounded-md bg-panel2 px-1.5">🥛 {e.lactose} lattosio</span>}
    </span>
  )
}

/** Banner nella Lista: feste dei prossimi 14 giorni non ancora messe in lista. */
export function BirthdayBanner({ onOpen }: { onOpen: (uid?: string) => void }) {
  const { events, orders } = useBirthdays()
  const today = new Date()
  const pending = (events ?? []).filter(
    (e) => e.isBirthday && dayDiff(today, parseISODate(e.date)) <= 14 && !orders.some((o) => o.event_uid === e.uid),
  )
  if (!pending.length) return null
  const e = pending[0]
  return (
    <button onClick={() => onOpen(e.uid)} className="mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border border-amber/50 bg-amber/10 p-3 text-left">
      <DateBadge iso={e.date} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">🎂 {e.title}</span>
        <span className="block text-sm text-amber">
          {pending.length > 1 ? `+ altre ${pending.length - 1} feste · ` : ''}Calcola le pizze →
        </span>
      </span>
    </button>
  )
}

export function BirthdaySheet({ open, onClose, initialUid }: { open: boolean; onClose: () => void; initialUid?: string }) {
  const { events, error, loading, orders, reload } = useBirthdays()
  const [party, setParty] = useState<Party | null>(null)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    if (!open) return setParty(null)
    if (initialUid) setParty(events?.find((e) => e.uid === initialUid) ?? null)
  }, [open, initialUid]) // eslint-disable-line react-hooks/exhaustive-deps

  const list = (events ?? []).filter((e) => showAll || e.isBirthday)
  const hidden = (events ?? []).length - (events ?? []).filter((e) => e.isBirthday).length

  const newManual = () =>
    setParty({ uid: `manual-${crypto.randomUUID()}`, date: toISODate(addDays(new Date(), 3)), time: null, title: '', description: '', kids: null, celiac: null, lactose: null, manual: true })

  return (
    <Sheet open={open} onClose={onClose} title="🎂 Compleanni">
      {party ? (
        <Calculator party={party} order={orders.find((o) => o.event_uid === party.uid)} onBack={() => setParty(null)} onDone={onClose} />
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold uppercase tracking-wider text-dim">Dal calendario</span>
            <button onClick={() => reload(true)} className="rounded-full bg-panel2 px-3 py-1.5 text-sm text-dim" disabled={loading}>
              {loading ? 'Carico…' : '↻ Aggiorna'}
            </button>
          </div>
          {error && <p className="rounded-2xl bg-panel2 p-4 text-dim">{error}</p>}
          {!error && !loading && list.length === 0 && <p className="rounded-2xl bg-panel2 p-4 text-dim">Nessuna festa nelle prossime settimane.</p>}
          <div className="space-y-2">
            {list.map((e) => {
              const o = orders.find((x) => x.event_uid === e.uid)
              return (
                <button key={e.uid} onClick={() => setParty(e)} className="flex w-full items-center gap-3 rounded-2xl bg-panel2 p-3 text-left active:bg-line">
                  <DateBadge iso={e.date} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-semibold">{e.title || 'Evento'}</span>
                    {e.time && <span className="block text-sm text-dim">ore {e.time}</span>}
                    {o ? <span className="block text-sm text-ok">✓ in lista: {o.pizzas}{o.special_pizzas ? ` + ${o.special_pizzas} s.g.` : ''} pizze</span> : <Counts e={e} />}
                  </span>
                  <span className="text-2xl text-dim">›</span>
                </button>
              )
            })}
          </div>
          {hidden > 0 && (
            <button className="mt-2 w-full py-2 text-sm text-dim" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Mostra solo i compleanni' : hidden === 1 ? 'Mostra anche l’altro evento' : `Mostra anche gli altri ${hidden} eventi`}
            </button>
          )}
          <Button kind="ghost" className="mt-4 w-full" onClick={newManual}>＋ Festa non in calendario</Button>
        </>
      )}
    </Sheet>
  )
}

function Calculator({ party, order, onBack, onDone }: { party: Party; order?: BirthdayOrder; onBack: () => void; onDone: () => void }) {
  const { addItem, showToast, me } = useData()
  const [title, setTitle] = useState(party.title)
  const [date, setDate] = useState(party.date)
  const [kids, setKids] = useState<number | null>(party.kids)
  const [special, setSpecial] = useState<number | null>(specialOf(party) || null)
  const [rules, setRules] = useState<PizzaRules>(loadRules)
  const [showRules, setShowRules] = useState(false)
  const [override, setOverride] = useState<{ regular: number | null; special: number | null } | null>(null)
  const [showDesc, setShowDesc] = useState(false)

  const today = new Date()
  const defaultDue = () => {
    const d = addDays(parseISODate(date), -1)
    return toISODate(dayDiff(today, d) < 0 ? today : d)
  }
  const [urg, setUrg] = useState<{ u: Urgency; d: string | null }>({ u: 'date', d: defaultDue() })
  useEffect(() => { setUrg({ u: 'date', d: defaultDue() }) }, [date]) // eslint-disable-line react-hooks/exhaustive-deps

  const calc = useMemo(() => pizzasFor(kids ?? 0, special ?? 0, rules), [kids, special, rules])
  const regular = override?.regular ?? calc.regular
  const sg = override?.special ?? calc.special
  useEffect(() => setOverride(null), [kids, special, rules])

  const setRule = (k: keyof PizzaRules, v: number | null) => {
    const r = { ...rules, [k]: Math.max(1, Math.round(v ?? 1)) }
    setRules(r)
    saveRules(r)
  }

  const submit = async () => {
    const note = `compleanno ${shortDate(parseISODate(date))}`
    const base = { unit: 'pz' as const, note, urgency: urg.u, due_date: urg.u === 'date' ? urg.d : null }
    if (regular > 0) await addItem({ name: PIZZA, qty: regular, ...base })
    if (sg > 0) await addItem({ name: PIZZA_SPECIAL, qty: sg, ...base })
    await store.saveBirthdayOrder({
      event_uid: party.uid, event_date: date, title: title.trim() || null, kids, special_kids: special,
      pizzas: regular + (order?.pizzas ?? 0), special_pizzas: sg + (order?.special_pizzas ?? 0), added_by: me,
    })
    showToast(`🍕 ${regular + sg} pizze in lista`)
    onDone()
  }

  return (
    <div>
      <button onClick={onBack} className="-mt-2 mb-3 text-dim">‹ Tutte le feste</button>
      {party.manual ? (
        <div className="space-y-2">
          <input className="w-full rounded-2xl bg-ink px-4 py-3.5 text-lg outline-none focus:ring-2 focus:ring-amber" placeholder="Festa di… (facoltativo)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <label className="flex items-center justify-between rounded-2xl bg-ink px-4 py-3 text-lg">
            <span className="text-dim">Giorno della festa</span>
            <input type="date" className="bg-transparent text-fg" value={date} min={toISODate(today)} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <DateBadge iso={party.date} />
          <div className="min-w-0">
            <div className="text-xl font-semibold">{party.title}</div>
            <div className="text-dim">{shortDate(parseISODate(party.date))}{party.time ? ` · ore ${party.time}` : ''}</div>
          </div>
        </div>
      )}
      {party.description && (
        <div className="mt-2">
          <button className="text-sm text-amber" onClick={() => setShowDesc(!showDesc)}>{showDesc ? '▲ Nascondi' : '▼ Leggi'} dettagli dal calendario</button>
          {showDesc && <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-ink p-3 text-sm text-dim">{party.description}</p>}
        </div>
      )}

      {order && (
        <p className="mt-3 rounded-2xl bg-ok/15 p-3 text-ok">
          ✓ Già in lista ({whenLabel(order.added_at)}{order.added_by ? `, ${shortName(order.added_by)}` : ''}): {order.pizzas} pizze
          {order.special_pizzas ? ` + ${order.special_pizzas} senza glutine/lattosio` : ''}. Se aggiungi ancora, si sommano.
        </p>
      )}

      <div className="mt-5 space-y-3">
        <Row label="👧 Bambini" hint={party.kids == null && !party.manual ? 'non trovato nel calendario' : undefined}>
          <Stepper value={kids} onChange={(v) => setKids(v == null ? null : Math.round(v))} />
        </Row>
        <Row label="🌾 Celiaci / 🥛 intolleranti lattosio">
          <Stepper value={special} onChange={(v) => setSpecial(v == null ? null : Math.round(v))} />
        </Row>
      </div>

      <div className="mt-5 rounded-2xl border border-amber/40 bg-amber/10 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <span className="font-display text-2xl tracking-wide">Da comprare</span>
          <button className="text-sm text-amber" onClick={() => setShowRules(!showRules)}>⚙️ Regole</button>
        </div>
        <Row label="🍕 Pizze">
          <Stepper value={regular || null} onChange={(v) => setOverride({ regular: Math.round(v ?? 0), special: sg })} />
        </Row>
        <div className="h-3" />
        <Row label="🍕 Senza glutine/lattosio">
          <Stepper value={sg || null} onChange={(v) => setOverride({ regular, special: Math.round(v ?? 0) })} />
        </Row>
        <p className="mt-3 text-sm text-dim">
          1 pizza ogni {rules.kidsPerPizza} bambini · 1 senza glutine/lattosio ogni {rules.specialKidsPerPizza} {rules.specialKidsPerPizza === 1 ? 'bambino' : 'bambini'} celiac{rules.specialKidsPerPizza === 1 ? 'o' : 'i'}/intolleranti
          {override && <> · <button className="text-amber underline" onClick={() => setOverride(null)}>ricalcola</button></>}
        </p>
        {showRules && (
          <div className="mt-3 space-y-3 border-t border-amber/30 pt-3">
            <Row label="Bambini per pizza"><Stepper value={rules.kidsPerPizza} onChange={(v) => setRule('kidsPerPizza', v)} /></Row>
            <Row label="Celiaci/intolleranti per pizza s.g."><Stepper value={rules.specialKidsPerPizza} onChange={(v) => setRule('specialKidsPerPizza', v)} /></Row>
          </div>
        )}
      </div>

      <div className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wider text-dim">Da comprare entro</div>
      <UrgencyPicker urgency={urg.u} due={urg.d} onChange={(u, d) => setUrg({ u, d })} />

      <Button className="mt-6 w-full" disabled={regular + sg === 0} onClick={submit}>
        Aggiungi {regular + sg} pizze alla lista
      </Button>
    </div>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-dot">{hint}</span>}
      </span>
      {children}
    </div>
  )
}

