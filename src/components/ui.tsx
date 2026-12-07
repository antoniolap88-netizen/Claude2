import { useEffect, type ReactNode } from 'react'
import { addDays, dueLabel, shortDate, toISODate, WEEKDAYS_SHORT } from '../lib/dates'
import type { Urgency } from '../lib/types'

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center fade-in" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="sheet-in relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border-t border-line bg-panel px-5 pb-safe pt-3">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line" />
        {title && <h2 className="mb-4 font-display text-3xl tracking-wide">{title}</h2>}
        <div className="pb-6">{children}</div>
      </div>
    </div>
  )
}

type BtnKind = 'primary' | 'ghost' | 'danger' | 'ok'
const BTN: Record<BtnKind, string> = {
  primary: 'bg-amber text-ink',
  ghost: 'bg-panel2 text-fg',
  danger: 'bg-dot/15 text-dot border border-dot/40',
  ok: 'bg-ok text-ink',
}
export function Button({ kind = 'primary', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind }) {
  return (
    <button
      {...p}
      className={`min-h-14 rounded-2xl px-5 text-lg font-semibold active:scale-[.97] transition disabled:opacity-40 ${BTN[kind]} ${className}`}
    />
  )
}

export function Chip({ on, onClick, children, className = '' }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`shrink-0 rounded-full px-4 py-2.5 text-base font-medium transition ${on ? 'bg-amber text-ink' : 'bg-panel2 text-dim'} ${className}`}
    >
      {children}
    </button>
  )
}

export const URGENCY_STYLE: Record<Urgency, { dot: string; label: string; on: string }> = {
  urgent: { dot: 'bg-dot', label: 'Urgente', on: 'bg-dot text-white' },
  date: { dot: 'bg-amber', label: 'Entro…', on: 'bg-amber text-ink' },
  normal: { dot: 'bg-dim', label: 'Non urgente', on: 'bg-fg text-ink' },
}

/** Scelta dell'urgenza: URGENTE / ENTRO (giorno) / NON URGENTE. */
export function UrgencyPicker({
  urgency, due, onChange, compact = false,
}: { urgency: Urgency; due: string | null; onChange: (u: Urgency, due: string | null) => void; compact?: boolean }) {
  const today = new Date()
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1))
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {(['urgent', 'date', 'normal'] as Urgency[]).map((u) => (
          <button
            key={u}
            onClick={() => onChange(u, u === 'date' ? due ?? toISODate(addDays(today, 1)) : null)}
            className={`flex items-center justify-center gap-2 rounded-2xl font-semibold transition ${compact ? 'min-h-11 text-sm' : 'min-h-14 text-base'} ${urgency === u ? URGENCY_STYLE[u].on : 'bg-panel2 text-dim'}`}
          >
            {urgency !== u && <span className={`h-2.5 w-2.5 rounded-full ${URGENCY_STYLE[u].dot}`} />}
            {u === 'date' && urgency === 'date' && due ? `Entro ${dueLabel(due).replace(/ \d.*/, '')}` : URGENCY_STYLE[u].label}
          </button>
        ))}
      </div>
      {urgency === 'date' && (
        <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((d) => {
            const iso = toISODate(d)
            return (
              <Chip key={iso} on={due === iso} onClick={() => onChange('date', iso)} className="!px-3">
                <span className="capitalize">{WEEKDAYS_SHORT[d.getDay()]}</span> {d.getDate()}
              </Chip>
            )
          })}
          <label className="relative shrink-0 rounded-full bg-panel2 px-4 py-2.5 text-dim">
            📅 {due && !days.some((d) => toISODate(d) === due) ? shortDate(new Date(due + 'T00:00')) : 'Altro'}
            <input
              type="date"
              className="absolute inset-0 opacity-0"
              min={toISODate(today)}
              value={due ?? ''}
              onChange={(e) => e.target.value && onChange('date', e.target.value)}
            />
          </label>
        </div>
      )}
    </div>
  )
}

export function Stepper({ value, onChange, step = 1 }: { value: number | null; onChange: (v: number | null) => void; step?: number }) {
  const v = value ?? 0
  return (
    <div className="flex items-center gap-2">
      <button className="h-14 w-14 rounded-2xl bg-panel2 text-3xl" onClick={() => onChange(v - step > 0 ? +(v - step).toFixed(2) : null)} aria-label="meno">−</button>
      <input
        inputMode="decimal"
        className="h-14 w-20 rounded-2xl bg-ink text-center text-2xl font-semibold outline-none focus:ring-2 focus:ring-amber"
        value={value == null ? '' : String(value).replace('.', ',')}
        placeholder="—"
        onChange={(e) => {
          const t = e.target.value.replace(',', '.')
          if (t === '') return onChange(null)
          const n = Number(t)
          if (!Number.isNaN(n) && n >= 0) onChange(n === 0 ? null : n)
        }}
      />
      <button className="h-14 w-14 rounded-2xl bg-panel2 text-3xl" onClick={() => onChange(+(v + step).toFixed(2))} aria-label="più">+</button>
    </div>
  )
}

export function Empty({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="px-8 py-16 text-center text-dim">
      <div className="mb-3 text-6xl">{emoji}</div>
      <div className="font-display text-3xl tracking-wide text-fg">{title}</div>
      <div className="mt-2">{children}</div>
    </div>
  )
}

/** Titolo di sezione nello stile del menù: testo, puntino, riga. */
export function SectionTitle({ dot, children, count }: { dot: string; children: ReactNode; count?: number }) {
  return (
    <div className="flex items-center gap-3 px-4 pb-2 pt-5">
      <span className="font-display text-2xl uppercase tracking-wide">{children}</span>
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
      <span className="h-px flex-1 bg-line" />
      {count != null && <span className="font-display text-xl text-dim">{count}</span>}
    </div>
  )
}
