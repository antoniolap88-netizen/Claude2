import { useMemo, useState } from 'react'
import { BirthdayBanner, BirthdaySheet } from '../components/BirthdaySheet'
import { ItemRow } from '../components/ItemRow'
import { ItemSheet, MessageSheet } from '../components/sheets'
import { Button, Chip, Empty, SectionTitle } from '../components/ui'
import { CATEGORIES } from '../lib/constants'
import { useData } from '../lib/data'
import { groupByUrgency, groupTitle } from '../lib/logic'
import type { Category, Urgency } from '../lib/types'

export const GROUP_DOT_CLASS: Record<Urgency, string> = { urgent: 'bg-dot', date: 'bg-amber', normal: 'bg-dim' }

export function ListScreen({ goAdd }: { goAdd: () => void }) {
  const { active, loaded } = useData()
  const [cat, setCat] = useState<Category | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [msgOpen, setMsgOpen] = useState(false)
  const [bday, setBday] = useState<{ uid?: string } | null>(null)

  const toBuy = useMemo(() => active.filter((i) => !i.taken), [active])
  const groups = useMemo(() => groupByUrgency(cat ? active.filter((i) => i.category === cat) : active), [active, cat])
  const editing = active.find((i) => i.id === editId) ?? null

  return (
    <div className="pb-40">
      <div className="-mx-0 flex gap-2 overflow-x-auto px-4 pt-3">
        <Chip on={cat === null} onClick={() => setCat(null)}>Tutto · {active.length}</Chip>
        {CATEGORIES.map((c) => {
          const n = active.filter((i) => i.category === c.id).length
          return <Chip key={c.id} on={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>{c.emoji} {c.label.split(' ')[0]} · {n}</Chip>
        })}
        <Chip on={false} onClick={() => setBday({})}>🎂 Compleanni</Chip>
      </div>
      <BirthdayBanner onOpen={(uid) => setBday({ uid })} />

      {loaded && active.length === 0 && (
        <Empty emoji="🎳" title="Lista vuota">
          Niente da comprare.<br />
          <button className="mt-6 rounded-2xl bg-amber px-6 py-4 text-lg font-semibold text-ink" onClick={goAdd}>＋ Aggiungi articoli</button>
        </Empty>
      )}
      {!loaded && <div className="p-10 text-center text-dim">Caricamento…</div>}

      {groups.map((g) => (
        <section key={g.key}>
          <SectionTitle dot={GROUP_DOT_CLASS[g.kind]} count={g.items.length}>{groupTitle(g)}</SectionTitle>
          {g.items.map((it) => <ItemRow key={it.id} item={it} onClick={() => setEditId(it.id)} />)}
        </section>
      ))}

      {toBuy.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-xl px-4">
          <Button className="w-full !bg-[#25d366] shadow-xl shadow-black/50" onClick={() => setMsgOpen(true)}>
            💬 Genera messaggio · {toBuy.length}
          </Button>
        </div>
      )}

      <ItemSheet item={editing} onClose={() => setEditId(null)} />
      <BirthdaySheet open={!!bday} initialUid={bday?.uid} onClose={() => setBday(null)} />
      <MessageSheet open={msgOpen} onClose={() => setMsgOpen(false)} items={toBuy} />
    </div>
  )
}
