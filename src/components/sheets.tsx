import { useEffect, useState } from 'react'
import { CATEGORIES, UNITS, shortName } from '../lib/constants'
import { useData } from '../lib/data'
import { whenLabel } from '../lib/dates'
import { buildWhatsAppMessage, capitalize, whatsAppUrl } from '../lib/logic'
import type { CatalogItem, Category, ListItem, Unit, Urgency } from '../lib/types'
import { Button, Chip, Sheet, Stepper, UrgencyPicker } from './ui'

const EMOJI_SUGGEST = ['🛒', '🥫', '🧀', '🥩', '🥬', '🍅', '🍋', '🥤', '🍾', '🍷', '🍺', '☕', '🍞', '🧂', '🍬', '🧽', '🧴', '🧻', '🗑️', '📦']

function UnitPicker({ unit, onChange }: { unit: Unit; onChange: (u: Unit) => void }) {
  return (
    <div className="-mx-1 flex flex-wrap gap-2 px-1">
      {UNITS.map((u) => (
        <Chip key={u} on={unit === u} onClick={() => onChange(u)}>{u}</Chip>
      ))}
    </div>
  )
}

const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wider text-dim">{children}</div>

const noteInput = 'w-full rounded-2xl bg-ink px-4 py-3.5 text-lg outline-none placeholder:text-dim/60 focus:ring-2 focus:ring-amber'

/** Modifica di una voce già in lista. */
export function ItemSheet({ item, onClose }: { item: ListItem | null; onClose: () => void }) {
  const { updateItem, deleteItem } = useData()
  const [qty, setQty] = useState<number | null>(null)
  const [unit, setUnit] = useState<Unit>('pz')
  const [note, setNote] = useState('')
  const [urg, setUrg] = useState<{ u: Urgency; d: string | null }>({ u: 'normal', d: null })

  useEffect(() => {
    if (!item) return
    setQty(item.qty); setUnit(item.unit); setNote(item.note ?? ''); setUrg({ u: item.urgency, d: item.due_date })
  }, [item?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null
  const save = () => {
    updateItem(item.id, { qty, unit, note: note.trim() || null, urgency: urg.u, due_date: urg.u === 'date' ? urg.d : null })
    onClose()
  }
  return (
    <Sheet open onClose={onClose} title={<span>{item.emoji} {item.name}</span>}>
      <div className="-mt-2 text-dim">
        Aggiunto da {item.added_by.map(shortName).join(', ') || '—'} · {whenLabel(item.created_at)}
      </div>
      <Label>Quantità</Label>
      <Stepper value={qty} onChange={setQty} step={unit === 'kg' || unit === 'L' ? 0.5 : 1} />
      <div className="mt-3"><UnitPicker unit={unit} onChange={setUnit} /></div>
      <Label>Nota</Label>
      <input className={noteInput} value={note} onChange={(e) => setNote(e.target.value)} placeholder="es. poco maturi, scadenza lunga" />
      <Label>Urgenza</Label>
      <UrgencyPicker urgency={urg.u} due={urg.d} onChange={(u, d) => setUrg({ u, d })} />
      <div className="mt-7 grid grid-cols-[auto_1fr] gap-3">
        <Button kind="danger" onClick={() => { deleteItem(item.id); onClose() }}>🗑️ Togli</Button>
        <Button onClick={save}>Salva</Button>
      </div>
    </Sheet>
  )
}

/** Aggiunta con dettagli (nota, quantità, unità) o creazione di un articolo nuovo. */
export function AddSheet({
  open, onClose, base, initialName = '', urgency, due,
}: { open: boolean; onClose: () => void; base: CatalogItem | null; initialName?: string; urgency: Urgency; due: string | null }) {
  const { addItem } = useData()
  const isNew = !base
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🛒')
  const [category, setCategory] = useState<Category>('cucina')
  const [qty, setQty] = useState<number | null>(1)
  const [unit, setUnit] = useState<Unit>('pz')
  const [note, setNote] = useState('')
  const [urg, setUrg] = useState<{ u: Urgency; d: string | null }>({ u: urgency, d: due })

  useEffect(() => {
    if (!open) return
    setName(base?.name ?? capitalize(initialName)); setEmoji(base?.emoji ?? '🛒'); setCategory(base?.category ?? 'cucina')
    setUnit(base?.default_unit ?? 'pz'); setQty(1); setNote(''); setUrg({ u: urgency, d: due })
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    if (!name.trim()) return
    addItem({
      name: capitalize(name), emoji: [...emoji.trim()].length ? emoji.trim() : '🛒', category, qty, unit,
      note: note.trim() || null, urgency: urg.u, due_date: urg.u === 'date' ? urg.d : null,
    })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={isNew ? 'Nuovo articolo' : <span>{base.emoji} {base.name}</span>}>
      {isNew && (
        <>
          <div className="flex gap-3">
            <input
              aria-label="Emoji"
              className="h-14 w-16 rounded-2xl bg-ink text-center text-3xl outline-none focus:ring-2 focus:ring-amber"
              value={emoji}
              onChange={(e) => setEmoji(e.target.value)}
            />
            <input autoFocus className={noteInput} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome articolo" />
          </div>
          <div className="-mx-1 mt-2 flex gap-1 overflow-x-auto px-1">
            {EMOJI_SUGGEST.map((e) => (
              <button key={e} onClick={() => setEmoji(e)} className={`h-11 w-11 shrink-0 rounded-xl text-2xl ${emoji === e ? 'bg-amber/30' : ''}`}>{e}</button>
            ))}
          </div>
          <Label>Categoria</Label>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => <Chip key={c.id} on={category === c.id} onClick={() => setCategory(c.id)}>{c.emoji} {c.label}</Chip>)}
          </div>
        </>
      )}
      <Label>Quantità</Label>
      <Stepper value={qty} onChange={setQty} step={unit === 'kg' || unit === 'L' ? 0.5 : 1} />
      <div className="mt-3"><UnitPicker unit={unit} onChange={setUnit} /></div>
      <Label>Nota</Label>
      <input className={noteInput} value={note} onChange={(e) => setNote(e.target.value)} placeholder="es. compleanno, scadenza lunga" />
      <Label>Urgenza</Label>
      <UrgencyPicker urgency={urg.u} due={urg.d} onChange={(u, d) => setUrg({ u, d })} />
      <Button className="mt-7 w-full" onClick={submit} disabled={!name.trim()}>Aggiungi alla lista</Button>
    </Sheet>
  )
}

/** Modifica di un articolo del catalogo. */
export function CatalogSheet({ item, onClose }: { item: CatalogItem | null; onClose: () => void }) {
  const { updateCatalog, deleteCatalog } = useData()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('')
  const [category, setCategory] = useState<Category>('cucina')
  const [unit, setUnit] = useState<Unit>('pz')
  const [confirmDel, setConfirmDel] = useState(false)
  useEffect(() => {
    if (!item) return
    setName(item.name); setEmoji(item.emoji); setCategory(item.category); setUnit(item.default_unit); setConfirmDel(false)
  }, [item?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!item) return null
  return (
    <Sheet open onClose={onClose} title="Modifica catalogo">
      <div className="flex gap-3">
        <input aria-label="Emoji" className="h-14 w-16 rounded-2xl bg-ink text-center text-3xl outline-none focus:ring-2 focus:ring-amber" value={emoji} onChange={(e) => setEmoji(e.target.value)} />
        <input className={noteInput} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <Label>Categoria</Label>
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => <Chip key={c.id} on={category === c.id} onClick={() => setCategory(c.id)}>{c.emoji} {c.label}</Chip>)}
      </div>
      <Label>Unità predefinita</Label>
      <UnitPicker unit={unit} onChange={setUnit} />
      <div className="mt-2 text-sm text-dim">Richiesto {item.use_count} {item.use_count === 1 ? 'volta' : 'volte'}</div>
      <div className="mt-7 grid grid-cols-[auto_1fr] gap-3">
        <Button kind="danger" onClick={() => (confirmDel ? (deleteCatalog(item.id), onClose()) : setConfirmDel(true))}>
          {confirmDel ? 'Sicuro?' : '🗑️'}
        </Button>
        <Button
          disabled={!name.trim()}
          onClick={async () => {
            const ok = await updateCatalog(item.id, { name: capitalize(name), emoji: emoji.trim() || '🛒', category, default_unit: unit })
            if (ok) onClose()
          }}
        >Salva</Button>
      </div>
    </Sheet>
  )
}

/** Anteprima del messaggio WhatsApp. */
export function MessageSheet({ open, onClose, items }: { open: boolean; onClose: () => void; items: ListItem[] }) {
  const { showToast } = useData()
  const text = buildWhatsAppMessage(items)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      showToast('Messaggio copiato ✅')
    } catch {
      showToast('Copia non riuscita: tieni premuto sul testo')
    }
  }
  const send = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    window.open(whatsAppUrl(text), '_blank', 'noopener')
  }
  return (
    <Sheet open={open} onClose={onClose} title="Messaggio WhatsApp">
      <pre className="max-h-[50dvh] select-text overflow-y-auto whitespace-pre-wrap rounded-2xl bg-[#0b141a] p-4 font-sans text-[15px] leading-relaxed text-[#e9edef]">
        <WaPreview text={text} />
      </pre>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button kind="ghost" onClick={copy}>📋 Copia</Button>
        <Button className="!bg-[#25d366] !px-3 !text-base !text-ink" onClick={send}>Invia su WhatsApp</Button>
      </div>
    </Sheet>
  )
}

/** Mostra *grassetto* e _corsivo_ come li vedrà WhatsApp. */
function WaPreview({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <b key={i}>{p.slice(1, -1)}</b>
        : p.startsWith('_') && p.endsWith('_') && p.length > 2 ? <i key={i} className="text-[#aebac1]">{p.slice(1, -1)}</i>
        : <span key={i}>{p}</span>,
      )}
    </>
  )
}
