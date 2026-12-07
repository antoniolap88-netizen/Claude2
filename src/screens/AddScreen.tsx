import { useMemo, useRef, useState } from 'react'
import { BirthdaySheet } from '../components/BirthdaySheet'
import { AddSheet, CatalogSheet } from '../components/sheets'
import { Chip, UrgencyPicker } from '../components/ui'
import { CATEGORIES } from '../lib/constants'
import { useData } from '../lib/data'
import { normName, qtyLabel } from '../lib/logic'
import type { CatalogItem, Category, Urgency } from '../lib/types'

const fold = (s: string) => normName(s).normalize('NFD').replace(/[̀-ͯ]/g, '')

export function AddScreen() {
  const { catalog, active, addItem, showToast } = useData()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Category | null>(null)
  const [urg, setUrg] = useState<{ u: Urgency; d: string | null }>({ u: 'normal', d: null })
  const [editMode, setEditMode] = useState(false)
  const [detail, setDetail] = useState<{ base: CatalogItem | null; name: string } | null>(null)
  const [editCat, setEditCat] = useState<CatalogItem | null>(null)
  const [popId, setPopId] = useState<string | null>(null)
  const [bday, setBday] = useState(false)
  const press = useRef<{ t?: number; long: boolean }>({ long: false })

  const inList = useMemo(() => new Map(active.map((i) => [normName(i.name), i])), [active])

  const shown = useMemo(() => {
    const f = fold(q)
    return catalog
      .filter((c) => (!cat || c.category === cat) && (!f || fold(c.name).includes(f)))
      .sort((a, b) => {
        if (f) {
          // prima chi inizia con la ricerca
          const sa = fold(a.name).startsWith(f) ? 0 : 1
          const sb = fold(b.name).startsWith(f) ? 0 : 1
          if (sa !== sb) return sa - sb
        }
        return b.use_count - a.use_count || a.name.localeCompare(b.name, 'it')
      })
  }, [catalog, q, cat])

  const exact = catalog.some((c) => normName(c.name) === normName(q))

  const tap = (c: CatalogItem) => {
    if (press.current.long) return
    if (editMode) return setEditCat(c)
    addItem({ name: c.name, qty: 1, unit: c.default_unit, urgency: urg.u, due_date: urg.d })
    setPopId(c.id + Date.now())
    const cur = inList.get(normName(c.name))
    const newQty = cur?.qty != null && cur.unit === c.default_unit ? cur.qty + 1 : 1
    showToast(`${c.emoji} ${c.name} ${qtyLabel(newQty, c.default_unit)}`, { label: 'Dettagli', run: () => setDetail({ base: c, name: c.name }) })
  }
  const startPress = (c: CatalogItem) => {
    press.current.long = false
    press.current.t = window.setTimeout(() => {
      press.current.long = true
      navigator.vibrate?.(15)
      editMode ? setEditCat(c) : setDetail({ base: c, name: c.name })
    }, 450)
  }
  const endPress = () => window.clearTimeout(press.current.t)

  return (
    <div className="pb-28">
      <div className="sticky top-[calc(56px+env(safe-area-inset-top))] z-20 space-y-3 border-b border-line bg-ink/95 px-4 pb-3 pt-3 backdrop-blur">
        <div className="relative">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="🔍 Cerca o crea un articolo…"
            className="h-14 w-full rounded-2xl bg-panel2 px-4 text-lg outline-none placeholder:text-dim focus:ring-2 focus:ring-amber"
          />
          {q && <button onClick={() => setQ('')} className="absolute right-2 top-2 h-10 w-10 text-xl text-dim" aria-label="Cancella">✕</button>}
        </div>
        {editMode ? (
          <div className="rounded-2xl bg-amber/15 px-4 py-3 text-amber">✏️ Tocca un articolo per modificarlo o eliminarlo dal catalogo.</div>
        ) : (
          <UrgencyPicker compact urgency={urg.u} due={urg.d} onChange={(u, d) => setUrg({ u, d })} />
        )}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
          <Chip on={cat === null} onClick={() => setCat(null)}>Tutto</Chip>
          {CATEGORIES.map((c) => <Chip key={c.id} on={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>{c.emoji} {c.label.split(' ')[0]}</Chip>)}
          <Chip on={false} onClick={() => setBday(true)}>🎂 Compleanno</Chip>
          <Chip on={editMode} onClick={() => setEditMode(!editMode)}>✏️ Modifica</Chip>
        </div>
      </div>

      {q.trim() && !exact && (
        <button
          onClick={() => setDetail({ base: null, name: q })}
          className="mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border-2 border-dashed border-amber/60 px-4 py-4 text-left text-lg text-amber"
        >
          <span className="text-3xl">＋</span> Crea «{q.trim()}» e aggiungilo
        </button>
      )}

      <div className="grid grid-cols-3 gap-2.5 p-4 min-[480px]:grid-cols-4">
        {shown.map((c) => {
          const li = inList.get(normName(c.name))
          const q = li ? qtyLabel(li.qty, li.unit) || '✓' : null
          return (
            <button
              key={popId?.startsWith(c.id) ? popId : c.id}
              onClick={() => tap(c)}
              onPointerDown={() => startPress(c)}
              onPointerUp={endPress}
              onPointerLeave={endPress}
              onPointerCancel={endPress}
              onContextMenu={(e) => e.preventDefault()}
              className={`pop relative flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl p-1.5 transition active:scale-95 ${li ? 'bg-amber/15 ring-2 ring-amber' : 'bg-panel'} ${editMode ? 'ring-1 ring-dashed ring-dim' : ''}`}
            >
              <span className="text-4xl leading-none">{c.emoji}</span>
              <span className="line-clamp-2 text-center text-[13px] font-medium leading-tight">{c.name}</span>
              {q && <span className="absolute right-1 top-1 rounded-lg bg-amber px-1.5 text-xs font-bold leading-5 text-ink">{q}</span>}
              {li?.urgency === 'urgent' && <span className="absolute left-2 top-2 h-2.5 w-2.5 rounded-full bg-dot" />}
            </button>
          )
        })}
      </div>
      {shown.length === 0 && !q && <div className="p-8 text-center text-dim">Nessun articolo in questa categoria.</div>}
      <p className="px-6 pb-4 text-center text-sm text-dim">Tocco = +1 · Tieni premuto = quantità, nota, unità</p>

      <AddSheet
        open={!!detail}
        onClose={() => { setDetail(null); setQ('') }}
        base={detail?.base ?? null}
        initialName={detail?.name}
        urgency={urg.u}
        due={urg.d}
      />
      <BirthdaySheet open={bday} onClose={() => setBday(false)} />
      <CatalogSheet item={editCat} onClose={() => setEditCat(null)} />
    </div>
  )
}
