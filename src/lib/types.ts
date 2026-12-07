export type Category = 'cucina' | 'bar' | 'pulizia'
export type Unit = 'pz' | 'kg' | 'L' | 'buste' | 'cartoni' | 'sacchetti' | 'scatole' | 'pacchi'
export type Urgency = 'urgent' | 'date' | 'normal'

export interface CatalogItem {
  id: string
  name: string
  emoji: string
  category: Category
  default_unit: Unit
  use_count: number
  created_by: string | null
  created_at: string
}

export interface ListItem {
  id: string
  catalog_id: string | null
  name: string
  emoji: string
  category: Category
  qty: number | null
  unit: Unit
  note: string | null
  urgency: Urgency
  /** YYYY-MM-DD, solo se urgency === 'date' */
  due_date: string | null
  added_by: string[]
  status: 'active' | 'bought'
  taken: boolean
  taken_by: string | null
  taken_at: string | null
  trip_id: string | null
  created_at: string
  updated_at: string
}

export interface Trip {
  id: string
  closed_at: string
  closed_by: string | null
  item_count: number
}

export interface AddInput {
  name: string
  emoji?: string
  category?: Category
  qty: number | null
  unit?: Unit
  note?: string | null
  urgency: Urgency
  due_date?: string | null
  added_by: string
}

export type ItemPatch = Partial<Pick<ListItem, 'qty' | 'unit' | 'note' | 'urgency' | 'due_date' | 'emoji'>>
export type CatalogPatch = Partial<Pick<CatalogItem, 'name' | 'emoji' | 'category' | 'default_unit'>>

export interface BirthdayOrder {
  event_uid: string
  event_date: string
  title: string | null
  kids: number | null
  special_kids: number | null
  pizzas: number
  special_pizzas: number
  added_by: string | null
  added_at: string
}

export type { CalendarEvent } from '../../api/birthdays'
