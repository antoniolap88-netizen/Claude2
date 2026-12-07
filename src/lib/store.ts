import type { AddInput, BirthdayOrder, CalendarEvent, CatalogItem, CatalogPatch, ItemPatch, ListItem, Trip } from './types'

export interface Store {
  mode: 'supabase' | 'demo'
  /** true se questo telefono ha già inserito il PIN giusto. */
  isUnlocked(): Promise<boolean>
  unlock(pin: string, name: string | null): Promise<void>
  lock(): Promise<void>

  loadCatalog(): Promise<CatalogItem[]>
  loadActive(): Promise<ListItem[]>
  loadHistory(): Promise<{ trips: Trip[]; items: ListItem[] }>

  addItem(input: AddInput): Promise<void>
  updateItem(id: string, patch: ItemPatch): Promise<void>
  deleteItem(id: string): Promise<void>
  setTaken(id: string, taken: boolean, by: string): Promise<void>
  closeTrip(by: string): Promise<void>

  updateCatalog(id: string, patch: CatalogPatch): Promise<void>
  deleteCatalog(id: string): Promise<void>

  /** Feste dal calendario condiviso (prossime settimane). */
  loadCalendar(): Promise<CalendarEvent[]>
  loadBirthdayOrders(): Promise<BirthdayOrder[]>
  saveBirthdayOrder(o: Omit<BirthdayOrder, 'added_at'>): Promise<void>

  /** Chiamata a ogni modifica fatta da chiunque. Restituisce la funzione di disiscrizione. */
  subscribe(onChange: () => void, onStatus?: (online: boolean) => void): () => void
}

export class UserError extends Error {}
