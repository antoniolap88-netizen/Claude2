import { useEffect, useMemo, useState } from 'react'
import { Chip, Empty, SectionTitle } from '../components/ui'
import { shortName } from '../lib/constants'
import { useData } from '../lib/data'
import { whenLabel } from '../lib/dates'
import { compareItems, normName, qtyLabel } from '../lib/logic'
import { store } from '../lib/store'
import type { History } from '../lib/ops'
import type { ListItem } from '../lib/types'

export function HistoryScreen() {
  const { catalog, version } = useData()
  const [data, setData] = useState<History | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [tab, setTab] = useState<'spese' | 'stats'>('spese')

  useEffect(() => {
    store.loadHistory().then(setData).catch(console.error)
  }, [version])

  const byTrip = useMemo(() => {
    const m = new Map<string, ListItem[]>()
    for (const i of data?.items ?? []) if (i.trip_id) m.set(i.trip_id, [...(m.get(i.trip_id) ?? []), i])
    return m
  }, [data])

  const requested = useMemo(() => [...catalog].filter((c) => c.use_count > 0).sort((a, b) => b.use_count - a.use_count).slice(0, 15), [catalog])
  const bought = useMemo(() => {
    const m = new Map<string, { name: string; emoji: string; n: number }>()
    for (const i of data?.items ?? []) {
      const k = normName(i.name)
      const e = m.get(k) ?? { name: i.name, emoji: i.emoji, n: 0 }
      e.n++
      m.set(k, e)
    }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 15)
  }, [data])
  const newOnes = useMemo(() => catalog.filter((c) => c.created_by).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 10), [catalog])

  return (
    <div className="pb-28">
      <div className="flex gap-2 px-4 pt-3">
        <Chip on={tab === 'spese'} onClick={() => setTab('spese')}>🧾 Spese chiuse</Chip>
        <Chip on={tab === 'stats'} onClick={() => setTab('stats')}>📊 Statistiche</Chip>
      </div>

      {tab === 'spese' && (
        <>
          {data && data.trips.length === 0 && <Empty emoji="🧾" title="Nessuna spesa chiusa">Le spese chiuse dalla Modalità spesa compaiono qui.</Empty>}
          <div className="mt-3 space-y-2 px-4">
            {data?.trips.map((t) => {
              const items = (byTrip.get(t.id) ?? []).sort(compareItems)
              const isOpen = open === t.id
              return (
                <div key={t.id} className="overflow-hidden rounded-2xl bg-panel">
                  <button onClick={() => setOpen(isOpen ? null : t.id)} className="flex w-full items-center gap-3 px-4 py-4 text-left">
                    <span className="text-2xl">🛒</span>
                    <span className="flex-1">
                      <span className="block text-lg font-semibold capitalize">{whenLabel(t.closed_at)}</span>
                      <span className="text-sm text-dim">{t.item_count} {t.item_count === 1 ? "articolo" : "articoli"}{t.closed_by ? ` · ${shortName(t.closed_by)}` : ''}</span>
                    </span>
                    <span className="text-dim">{isOpen ? '▲' : '▼'}</span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-line px-4 py-2">
                      {items.map((i) => (
                        <div key={i.id} className="flex gap-2 py-1.5">
                          <span>{i.emoji}</span>
                          <span className="flex-1">{i.name} <span className="text-amber">{qtyLabel(i.qty, i.unit)}</span>
                            {i.note && <i className="text-dim"> ({i.note})</i>}</span>
                          <span className="text-sm text-dim">{i.added_by.map(shortName).join(', ')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {tab === 'stats' && (
        <>
          <SectionTitle dot="bg-dot">Più richiesti</SectionTitle>
          <Ranking rows={requested.map((c) => ({ name: c.name, emoji: c.emoji, n: c.use_count }))} unit="richieste" />
          <SectionTitle dot="bg-amber">Più comprati</SectionTitle>
          <Ranking rows={bought} unit="spese" />
          {newOnes.length > 0 && (
            <>
              <SectionTitle dot="bg-ok">Aggiunti al catalogo</SectionTitle>
              <div className="flex flex-wrap gap-2 px-4">
                {newOnes.map((c) => (
                  <span key={c.id} className="rounded-full bg-panel px-3 py-1.5">{c.emoji} {c.name} <span className="text-sm text-dim">· {shortName(c.created_by!)}</span></span>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

function Ranking({ rows, unit }: { rows: { name: string; emoji: string; n: number }[]; unit: string }) {
  if (!rows.length) return <div className="px-4 text-dim">Ancora nessun dato.</div>
  const max = rows[0].n
  return (
    <div className="space-y-1.5 px-4">
      {rows.map((r, i) => (
        <div key={r.name} className="flex items-center gap-3">
          <span className="w-6 text-right font-display text-xl text-dim">{i + 1}</span>
          <span className="text-2xl">{r.emoji}</span>
          <span className="relative h-9 flex-1 overflow-hidden rounded-lg bg-panel">
            <span className="absolute inset-y-0 left-0 rounded-lg bg-amber/25" style={{ width: `${(r.n / max) * 100}%` }} />
            <span className="relative flex h-full items-center justify-between px-3">
              <span className="truncate">{r.name}</span>
              <span className="text-sm text-dim" title={unit}>{r.n}</span>
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}
