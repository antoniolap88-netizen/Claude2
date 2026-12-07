import { useMemo, useState } from 'react'
import { Button, Empty, SectionTitle, Sheet } from '../components/ui'
import { shortName } from '../lib/constants'
import { useData } from '../lib/data'
import { groupByUrgency, groupTitle, qtyLabel } from '../lib/logic'
import { GROUP_DOT_CLASS } from './ListScreen'

export function ShopScreen() {
  const { active, setTaken, closeTrip, showToast } = useData()
  const [confirm, setConfirm] = useState(false)
  const groups = useMemo(() => groupByUrgency(active), [active])
  const taken = active.filter((i) => i.taken).length

  if (!active.length) return <Empty emoji="🛍️" title="Niente da comprare">La lista è vuota.</Empty>

  return (
    <div className="pb-44">
      <div className="px-4 pt-4">
        <div className="mb-1 flex justify-between font-display text-2xl tracking-wide">
          <span>Presi</span>
          <span className="text-amber">{taken} / {active.length}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-panel2">
          <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${(taken / active.length) * 100}%` }} />
        </div>
      </div>

      {groups.map((g) => (
        <section key={g.key}>
          <SectionTitle dot={GROUP_DOT_CLASS[g.kind]}>{groupTitle(g)}</SectionTitle>
          {g.items.map((it) => (
            <button
              key={it.id}
              onClick={() => { navigator.vibrate?.(10); setTaken(it.id, !it.taken) }}
              className={`flex w-full items-center gap-4 border-b border-line/60 px-4 py-4 text-left transition active:bg-panel2 ${it.taken ? 'opacity-45' : ''}`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 text-2xl font-bold ${it.taken ? 'border-ok bg-ok text-ink' : 'border-dim'}`}>
                {it.taken ? '✓' : ''}
              </span>
              <span className="text-3xl leading-none">{it.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-xl font-semibold ${it.taken ? 'line-through' : ''}`}>
                  {it.name} {it.qty != null && <span className="text-amber">{qtyLabel(it.qty, it.unit)}</span>}
                </span>
                {it.note && <span className="block italic text-amber/80">{it.note}</span>}
                {it.taken && it.taken_by && <span className="block text-sm text-dim">preso da {shortName(it.taken_by)}</span>}
              </span>
            </button>
          ))}
        </section>
      ))}

      <div className="fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-xl px-4">
        <Button kind="ok" className="w-full shadow-xl shadow-black/50" disabled={!taken} onClick={() => setConfirm(true)}>
          ✅ Chiudi spesa ({taken})
        </Button>
      </div>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Chiudi spesa?">
        <p className="text-lg">
          <b className="text-ok">{taken}</b> {taken === 1 ? 'voce presa va' : 'voci prese vanno'} nello storico.
          {active.length - taken > 0 && <> <b className="text-amber">{active.length - taken}</b> non {active.length - taken === 1 ? 'presa resta' : 'prese restano'} in lista.</>}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button kind="ghost" onClick={() => setConfirm(false)}>Annulla</Button>
          <Button kind="ok" onClick={async () => {
            setConfirm(false)
            if (await closeTrip()) showToast('Spesa chiusa 🎉')
          }}>Chiudi</Button>
        </div>
      </Sheet>
    </div>
  )
}
