import type { Category, Unit } from './types'

export const STAFF = ['Antonio', 'Sara', 'Mary', 'Asia', 'Sonny', 'Pier', 'Francesca', 'Beatrice'] as const

/** Come appare il nome nel messaggio WhatsApp. */
export const SHORT_NAMES: Record<string, string> = { Antonio: 'Anto' }
export const shortName = (n: string) => SHORT_NAMES[n] ?? n

export const UNITS: Unit[] = ['pz', 'kg', 'L', 'buste', 'cartoni', 'sacchetti', 'scatole', 'pacchi']

/** Singolare delle unità "a parole". */
export const UNIT_SINGULAR: Record<Unit, string> = {
  pz: 'pz', kg: 'kg', L: 'L',
  buste: 'busta', cartoni: 'cartone', sacchetti: 'sacchetto', scatole: 'scatola', pacchi: 'pacco',
}

export const CATEGORIES: { id: Category; label: string; emoji: string }[] = [
  { id: 'cucina', label: 'Cucina', emoji: '🍳' },
  { id: 'bar', label: 'Bar', emoji: '🍸' },
  { id: 'pulizia', label: 'Pulizia / monouso', emoji: '🧽' },
]
export const CATEGORY_ORDER: Record<Category, number> = { cucina: 0, bar: 1, pulizia: 2 }
