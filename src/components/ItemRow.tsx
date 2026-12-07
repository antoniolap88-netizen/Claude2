import { shortName } from '../lib/constants'
import { dueLabel, whenLabel } from '../lib/dates'
import { qtyLabel } from '../lib/logic'
import type { ListItem } from '../lib/types'

export function ItemRow({ item, onClick, showUrgency = false }: { item: ListItem; onClick: () => void; showUrgency?: boolean }) {
  const q = qtyLabel(item.qty, item.unit)
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-b border-line/60 px-4 py-3 text-left active:bg-panel2">
      <span className="text-3xl leading-none">{item.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate text-lg font-semibold">{item.name}</span>
          {q && <span className="shrink-0 rounded-md bg-amber px-1.5 text-sm font-bold leading-6 text-ink">{q}</span>}
        </span>
        {item.note && <span className="block truncate italic text-amber/90">{item.note}</span>}
        <span className="block truncate text-sm text-dim">
          {showUrgency && item.urgency === 'urgent' && <span className="text-dot">Urgente · </span>}
          {showUrgency && item.urgency === 'date' && item.due_date && <span className="text-amber">Entro {dueLabel(item.due_date)} · </span>}
          {item.added_by.map(shortName).join(', ')} · {whenLabel(item.updated_at)}
        </span>
      </span>
      {item.taken && <span className="text-xl text-ok">✓</span>}
    </button>
  )
}
